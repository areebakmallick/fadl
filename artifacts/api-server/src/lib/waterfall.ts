import { and, eq, inArray, isNull, lte, ne } from "drizzle-orm";
import {
  db,
  foodClaimsTable,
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

export async function recalculatePostStatus(postId: number): Promise<void> {
  const [post] = await db
    .select()
    .from(foodPostsTable)
    .where(eq(foodPostsTable.id, postId))
    .limit(1);

  if (!post) return;

  const claims = await db
    .select()
    .from(foodClaimsTable)
    .where(eq(foodClaimsTable.postId, postId));

  const activeClaims = claims.filter((c) => c.status === "claimed");
  const pickedUpClaims = claims.filter((c) => c.status === "picked_up");
  const claimedPlates = [...activeClaims, ...pickedUpClaims].reduce(
    (sum, c) => sum + c.platesClaimed,
    0,
  );
  const walkInTaken = post.walkInPlatesTaken ?? 0;
  const platesRemaining = Math.max(
    0,
    post.totalPlates - claimedPlates - walkInTaken,
  );
  const now = Date.now();

  let status: string;
  if (
    platesRemaining === 0 &&
    activeClaims.length === 0 &&
    (pickedUpClaims.length > 0 || walkInTaken > 0)
  ) {
    status = "picked_up";
  } else if (post.pickupDeadline.getTime() <= now) {
    status = "expired";
  } else if (platesRemaining === 0 && activeClaims.length > 0) {
    status = "fully_claimed";
  } else if (claimedPlates > 0 || walkInTaken > 0) {
    status = "partly_claimed";
  } else {
    status = "available";
  }

  await db
    .update(foodPostsTable)
    .set({ platesRemaining, status })
    .where(eq(foodPostsTable.id, postId));
}

export async function processWaterfallTimers(): Promise<void> {
  try {
    const now = new Date();

    // 1. Release uncollected claims whose post deadline has passed
    const overdueClaims = await db
      .select({
        claimId: foodClaimsTable.id,
        postId: foodClaimsTable.postId,
      })
      .from(foodClaimsTable)
      .innerJoin(foodPostsTable, eq(foodClaimsTable.postId, foodPostsTable.id))
      .where(
        and(
          eq(foodClaimsTable.status, "claimed"),
          lte(foodPostsTable.pickupDeadline, now),
        ),
      );

    if (overdueClaims.length > 0) {
      const claimIds = overdueClaims.map((c) => c.claimId);
      await db
        .update(foodClaimsTable)
        .set({ status: "released" })
        .where(inArray(foodClaimsTable.id, claimIds));

      const affectedPostIds = Array.from(
        new Set(overdueClaims.map((c) => c.postId)),
      );
      for (const pid of affectedPostIds) {
        await recalculatePostStatus(pid);
        // Re-offer released plates if the post still has time left before deadline
        const [freshPost] = await db
          .select()
          .from(foodPostsTable)
          .where(eq(foodPostsTable.id, pid))
          .limit(1);
        if (
          freshPost &&
          freshPost.platesRemaining > 0 &&
          freshPost.pickupDeadline.getTime() > Date.now()
        ) {
          const [host] = await db
            .select()
            .from(usersTable)
            .where(eq(usersTable.id, freshPost.hostId))
            .limit(1);
          if (host) {
            await runAutoOfferWaterfall(freshPost, host);
          }
        }
      }
      logger.info(
        { count: claimIds.length },
        "Released uncollected claims past pickup deadline",
      );
    }

    // 2. Expire overdue food posts
    const expiredPosts = await db
      .update(foodPostsTable)
      .set({ status: "expired" })
      .where(
        and(
          inArray(foodPostsTable.status, [
            "available",
            "partly_claimed",
            "fully_claimed",
          ]),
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
