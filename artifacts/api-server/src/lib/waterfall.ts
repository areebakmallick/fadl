import { and, eq, inArray, isNull, lte, ne } from "drizzle-orm";
import {
  db,
  foodOffersTable,
  foodPostsTable,
  standingClaimsTable,
  usersTable,
  type FoodPostRow,
  type UserRow,
} from "@workspace/db";
import { haversineKm } from "./geo";
import { logger } from "./logger";

const EXCLUSIVE_OFFER_MS = 10 * 60 * 1000; // 10 minutes

export async function runAutoOfferWaterfall(
  post: FoodPostRow,
  host: UserRow,
): Promise<number> {
  const now = new Date();
  if (post.pickupDeadline.getTime() <= now.getTime() || post.platesRemaining <= 0) {
    return 0;
  }

  const candidates = await db
    .select({
      standing: standingClaimsTable,
      receiver: usersTable,
    })
    .from(standingClaimsTable)
    .innerJoin(usersTable, eq(standingClaimsTable.receiverId, usersTable.id))
    .where(
      and(
        eq(standingClaimsTable.active, true),
        ne(usersTable.id, host.id),
        inArray(usersTable.role, ["receiver", "both"]),
      ),
    );

  const postAllergens = new Set(post.allergens ?? []);
  const minutesUntilDeadline = Math.max(
    0,
    (post.pickupDeadline.getTime() - now.getTime()) / 60_000,
  );

  const matched: Array<{
    receiverId: number;
    maxPlates: number;
    distanceKm: number | null;
  }> = [];

  for (const { standing, receiver } of candidates) {
    if (standing.halalOnly && !post.isHalal) continue;
    if (standing.vegetarianOnly && !post.isVegetarian) continue;

    if (
      standing.excludeAllergens &&
      standing.excludeAllergens.some((a) => postAllergens.has(a))
    ) {
      continue;
    }

    if (
      standing.eventTypes &&
      standing.eventTypes.length > 0 &&
      !standing.eventTypes.includes(post.eventType)
    ) {
      continue;
    }

    if (standing.pickupWithinMinutes > minutesUntilDeadline) {
      continue;
    }

    let distanceKm: number | null = null;
    if (
      host.latitude !== null &&
      host.longitude !== null &&
      receiver.latitude !== null &&
      receiver.longitude !== null
    ) {
      distanceKm = haversineKm(
        host.latitude,
        host.longitude,
        receiver.latitude,
        receiver.longitude,
      );
      if (distanceKm > standing.maxDistanceKm) {
        continue;
      }
    }

    matched.push({
      receiverId: receiver.id,
      maxPlates: standing.maxPlates,
      distanceKm,
    });
  }

  // Closest first
  matched.sort((a, b) => {
    if (a.distanceKm !== null && b.distanceKm !== null) {
      return a.distanceKm - b.distanceKm;
    }
    if (a.distanceKm !== null) return -1;
    if (b.distanceKm !== null) return 1;
    return 0;
  });

  if (matched.length === 0) {
    await db
      .update(foodPostsTable)
      .set({ openToAllAt: now })
      .where(eq(foodPostsTable.id, post.id));
    return 0;
  }

  const exclusiveUntil = new Date(now.getTime() + EXCLUSIVE_OFFER_MS);
  let remainingToOffer = post.platesRemaining;
  const offersToInsert: Array<{
    postId: number;
    receiverId: number;
    offeredPlates: number;
    distanceKm: number | null;
    status: string;
    exclusiveUntil: Date;
  }> = [];

  for (const m of matched) {
    if (remainingToOffer <= 0) break;
    const offeredPlates = Math.min(m.maxPlates, remainingToOffer);
    offersToInsert.push({
      postId: post.id,
      receiverId: m.receiverId,
      offeredPlates,
      distanceKm: m.distanceKm,
      status: "pending",
      exclusiveUntil,
    });
    remainingToOffer -= offeredPlates;
  }

  if (offersToInsert.length > 0) {
    await db.insert(foodOffersTable).values(offersToInsert);
    logger.info(
      { postId: post.id, offersCount: offersToInsert.length },
      "Created exclusive standing-claim offers",
    );
  } else {
    await db
      .update(foodPostsTable)
      .set({ openToAllAt: now })
      .where(eq(foodPostsTable.id, post.id));
  }

  return offersToInsert.length;
}

export async function processWaterfallTimers(): Promise<void> {
  try {
    const now = new Date();

    // 1. Expire overdue food posts
    const expiredPosts = await db
      .update(foodPostsTable)
      .set({ status: "expired" })
      .where(
        and(
          inArray(foodPostsTable.status, ["available", "partly_claimed"]),
          lte(foodPostsTable.pickupDeadline, now),
        ),
      )
      .returning({ id: foodPostsTable.id });

    if (expiredPosts.length > 0) {
      logger.info({ count: expiredPosts.length }, "Auto-expired overdue food posts");
    }

    // 2. Expire overdue exclusive offers
    const expiredOffers = await db
      .update(foodOffersTable)
      .set({ status: "expired" })
      .where(
        and(
          eq(foodOffersTable.status, "pending"),
          lte(foodOffersTable.exclusiveUntil, now),
        ),
      )
      .returning({ id: foodOffersTable.id, postId: foodOffersTable.postId });

    if (expiredOffers.length > 0) {
      logger.info({ count: expiredOffers.length }, "Expired 10-minute exclusive offers");
    }

    // 3. Open any active post whose exclusive offers have all ended
    const closedPosts = await db
      .select({ id: foodPostsTable.id })
      .from(foodPostsTable)
      .where(
        and(
          inArray(foodPostsTable.status, ["available", "partly_claimed"]),
          isNull(foodPostsTable.openToAllAt),
        ),
      );

    if (closedPosts.length > 0) {
      const postIds = closedPosts.map((p) => p.id);
      const stillPending = await db
        .select({ postId: foodOffersTable.postId })
        .from(foodOffersTable)
        .where(
          and(
            inArray(foodOffersTable.postId, postIds),
            eq(foodOffersTable.status, "pending"),
          ),
        );

      const pendingPostSet = new Set(stillPending.map((r) => r.postId));
      const toOpen = postIds.filter((id) => !pendingPostSet.has(id));

      if (toOpen.length > 0) {
        await db
          .update(foodPostsTable)
          .set({ openToAllAt: now })
          .where(inArray(foodPostsTable.id, toOpen));
        logger.info({ postIds: toOpen }, "Opened unclaimed posts to all receivers");
      }
    }
  } catch (err) {
    logger.error({ err }, "Error running waterfall & expiration timers");
  }
}
