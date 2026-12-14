import { Router, type IRouter } from "express";
import { and, desc, eq, gt, inArray, isNotNull, ne, sql } from "drizzle-orm";
import {
  db,
  foodClaimsTable,
  foodOffersTable,
  foodPostsTable,
  usersTable,
  type FoodPostRow,
} from "@workspace/db";
import {
  AdjustOpenTablePlatesBody,
  AdjustOpenTablePlatesParams,
  CreateFoodPostBody,
  GetFoodPostParams,
  DeleteFoodPostParams,
  MarkOpenTableOnMyWayParams,
  OpenPostToCommunityParams,
  UpdateFoodPostStatusParams,
  UpdateFoodPostStatusBody,
  SkipOfferWaitParams,
} from "@workspace/api-zod";
import { getSessionUser } from "../lib/auth";
import { ensureFreshSampleData } from "../lib/seed";
import {
  processWaterfallTimers,
  recalculatePostStatus,
  runAutoOfferWaterfall,
} from "../lib/waterfall";
import { haversineKm } from "../lib/geo";

const router: IRouter = Router();

interface ClaimSummary {
  id: number;
  receiverId: number;
  receiverName: string;
  receiverType: string | null;
  receiverVerified: boolean;
  platesClaimed: number;
  pickupCode: string;
  status: "claimed" | "picked_up" | "released" | "cancelled";
  claimedAt: string;
  pickedUpAt: string | null;
  rating: string | null;
  ratingNote: string | null;
}

interface OfferSummary {
  id: number;
  receiverId: number;
  receiverName: string;
  offeredPlates: number;
  status: "pending" | "accepted" | "declined" | "expired";
  exclusiveUntil: string;
}

function serializePost(
  row: FoodPostRow,
  claims: ClaimSummary[] = [],
  pendingOffers: OfferSummary[] = [],
) {
  return {
    id: row.id,
    hostId: row.hostId,
    dishName: row.dishName,
    eventType: row.eventType as
      | "iftar"
      | "eid_event"
      | "community_dinner"
      | "wedding_walima"
      | "conference"
      | "other",
    quantity: row.quantity,
    unit: row.unit as "plates" | "trays",
    platesPerTray: row.platesPerTray ?? null,
    totalPlates: row.totalPlates,
    platesRemaining: row.platesRemaining,
    pickupDeadline: row.pickupDeadline.toISOString(),
    cookedAt: row.cookedAt.toISOString(),
    storageMethod: row.storageMethod as
      | "kept_hot"
      | "refrigerated"
      | "room_temperature",
    allergens: (row.allergens ?? []) as Array<
      "nuts" | "dairy" | "gluten" | "eggs" | "seafood" | "sesame"
    >,
    isHalal: row.isHalal,
    isVegetarian: row.isVegetarian,
    pickupNotes: row.pickupNotes ?? null,
    photoDataUrl: row.photoDataUrl ?? null,
    status: row.status as
      | "available"
      | "partly_claimed"
      | "fully_claimed"
      | "picked_up"
      | "expired",
    openToAllAt: row.openToAllAt ? row.openToAllAt.toISOString() : null,
    openTableAt: row.openTableAt ? row.openTableAt.toISOString() : null,
    openTableStatus: (row.openTableStatus ?? "plenty") as
      | "plenty"
      | "running_low"
      | "almost_gone"
      | "all_gone",
    openTableUpdatedAt: row.openTableUpdatedAt
      ? row.openTableUpdatedAt.toISOString()
      : row.openTableAt
        ? row.openTableAt.toISOString()
        : null,
    openTableCountUpdated: Boolean(row.openTableCountUpdated),
    onMyWayCount: row.onMyWayCount ?? 0,
    isSample: row.isSample,
    createdAt: row.createdAt.toISOString(),
    claims,
    pendingOffers,
  };
}

async function hydratePostsForHost(rows: FoodPostRow[]) {
  if (rows.length === 0) return [];
  const postIds = rows.map((r) => r.id);

  const [claimRows, offerRows] = await Promise.all([
    db
      .select({
        claim: foodClaimsTable,
        receiverName: usersTable.organizationName,
        receiverType: usersTable.receiverType,
        receiverVerified: usersTable.verified,
      })
      .from(foodClaimsTable)
      .innerJoin(usersTable, eq(foodClaimsTable.receiverId, usersTable.id))
      .where(inArray(foodClaimsTable.postId, postIds))
      .orderBy(desc(foodClaimsTable.claimedAt)),
    db
      .select({
        offer: foodOffersTable,
        receiverName: usersTable.organizationName,
      })
      .from(foodOffersTable)
      .innerJoin(usersTable, eq(foodOffersTable.receiverId, usersTable.id))
      .where(
        and(
          inArray(foodOffersTable.postId, postIds),
          eq(foodOffersTable.status, "pending"),
        ),
      ),
  ]);

  const claimsByPost = new Map<number, ClaimSummary[]>();
  for (const r of claimRows) {
    const arr = claimsByPost.get(r.claim.postId) ?? [];
    arr.push({
      id: r.claim.id,
      receiverId: r.claim.receiverId,
      receiverName: r.receiverName,
      receiverType: r.receiverType ?? null,
      receiverVerified: r.receiverVerified,
      platesClaimed: r.claim.platesClaimed,
      pickupCode: r.claim.pickupCode,
      status: r.claim.status as "claimed" | "picked_up" | "released" | "cancelled",
      claimedAt: r.claim.claimedAt.toISOString(),
      pickedUpAt: r.claim.pickedUpAt ? r.claim.pickedUpAt.toISOString() : null,
      rating: r.claim.rating ?? null,
      ratingNote: r.claim.ratingNote ?? null,
    });
    claimsByPost.set(r.claim.postId, arr);
  }

  const offersByPost = new Map<number, OfferSummary[]>();
  for (const r of offerRows) {
    const arr = offersByPost.get(r.offer.postId) ?? [];
    arr.push({
      id: r.offer.id,
      receiverId: r.offer.receiverId,
      receiverName: r.receiverName,
      offeredPlates: r.offer.offeredPlates,
      status: r.offer.status as "pending" | "accepted" | "declined" | "expired",
      exclusiveUntil: r.offer.exclusiveUntil.toISOString(),
    });
    offersByPost.set(r.offer.postId, arr);
  }

  return rows.map((row) =>
    serializePost(
      row,
      claimsByPost.get(row.id) ?? [],
      offersByPost.get(row.id) ?? [],
    ),
  );
}

router.get("/posts/mine", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  try {
    await processWaterfallTimers();

    const rows = await db
      .select()
      .from(foodPostsTable)
      .where(eq(foodPostsTable.hostId, user.id))
      .orderBy(desc(foodPostsTable.createdAt));

    const hydrated = await hydratePostsForHost(rows);
    const nowMs = Date.now();
    const eighteenHoursAgo = nowMs - 18 * 60 * 60 * 1000;

    const tonightPosts: typeof hydrated = [];
    const pastPosts: typeof hydrated = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const post = hydrated[i];
      const isRecentNonSample =
        !row.isSample &&
        (row.createdAt.getTime() >= eighteenHoursAgo ||
          row.pickupDeadline.getTime() > nowMs ||
          row.status === "available" ||
          row.status === "partly_claimed" ||
          row.status === "fully_claimed");

      if (isRecentNonSample) {
        tonightPosts.push(post);
      } else {
        pastPosts.push(post);
      }
    }

    const activeStatuses = new Set(["available", "partly_claimed"]);
    const activeCount = tonightPosts.filter((p) => activeStatuses.has(p.status)).length;
    const tonightPlatesTotal = tonightPosts.reduce((sum, p) => sum + p.totalPlates, 0);
    const tonightPlatesLeft = tonightPosts
      .filter((p) => activeStatuses.has(p.status))
      .reduce((sum, p) => sum + p.platesRemaining, 0);

    res.json({
      tonightPosts,
      pastPosts,
      savedPickupNotes: user.savedPickupNotes ?? null,
      summary: {
        activeCount,
        tonightPlatesTotal,
        tonightPlatesLeft,
        pastCount: pastPosts.length,
      },
    });
  } catch (err) {
    req.log.error({ err }, "Error listing host posts");
    res.status(500).json({ error: "Failed to load your posts." });
  }
});

router.get("/posts/nearby", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  try {
    await ensureFreshSampleData();
    await processWaterfallTimers();

    // Never include host's own posts
    const rows = await db
      .select({
        post: foodPostsTable,
        host: usersTable,
      })
      .from(foodPostsTable)
      .innerJoin(usersTable, eq(foodPostsTable.hostId, usersTable.id))
      .where(
        and(
          inArray(foodPostsTable.status, ["available", "partly_claimed"]),
          ne(foodPostsTable.hostId, user.id),
        ),
      )
      .orderBy(foodPostsTable.pickupDeadline);

    const myPendingOffers = await db
      .select()
      .from(foodOffersTable)
      .where(
        and(
          eq(foodOffersTable.receiverId, user.id),
          eq(foodOffersTable.status, "pending"),
        ),
      );

    const offerByPostId = new Map(myPendingOffers.map((o) => [o.postId, o]));
    const maxDist = user.maxTravelDistanceKm ?? null;

    const exclusiveOffers = [];
    const openPosts = [];

    for (const { post, host } of rows) {
      if (post.platesRemaining <= 0) continue;

      let distanceKm: number | null = null;
      if (
        user.latitude !== null &&
        user.longitude !== null &&
        host.latitude !== null &&
        host.longitude !== null
      ) {
        distanceKm = haversineKm(
          user.latitude,
          user.longitude,
          host.latitude,
          host.longitude,
        );
      }

      const withinRange =
        distanceKm === null || maxDist === null ? true : distanceKm <= maxDist;

      const myOffer = offerByPostId.get(post.id);
      const base = serializePost(post);
      const nearbyItem = {
        ...base,
        hostName: host.organizationName,
        hostType: host.hostType ?? null,
        hostAddress: host.address,
        hostContactName: host.contactName,
        hostContactPhone: host.contactPhone,
        hostLatitude: host.latitude ?? null,
        hostLongitude: host.longitude ?? null,
        distanceKm,
        withinRange,
        offerId: myOffer ? myOffer.id : null,
        offeredPlates: myOffer
          ? Math.min(myOffer.offeredPlates, post.platesRemaining)
          : null,
        offerExpiresAt: myOffer ? myOffer.exclusiveUntil.toISOString() : null,
      };

      if (myOffer) {
        exclusiveOffers.push(nearbyItem);
      } else if (post.openToAllAt !== null) {
        openPosts.push(nearbyItem);
      }
    }

    const byDistance = (
      a: { distanceKm: number | null },
      b: { distanceKm: number | null },
    ) => {
      if (a.distanceKm !== null && b.distanceKm !== null) {
        return a.distanceKm - b.distanceKm;
      }
      return 0;
    };

    exclusiveOffers.sort(byDistance);
    openPosts.sort(byDistance);

    res.json({
      exclusiveOffers,
      posts: openPosts,
      receiverMaxDistanceKm: maxDist,
      receiverVerified: user.verified,
    });
  } catch (err) {
    req.log.error({ err }, "Error listing nearby posts");
    res.status(500).json({ error: "Failed to load nearby food posts." });
  }
});

router.post("/posts", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  if (user.role !== "host" && user.role !== "both") {
    res.status(403).json({ error: "Only host accounts can post leftover food." });
    return;
  }

  const parsed = CreateFoodPostBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid food post." });
    return;
  }

  const data = parsed.data;

  if (
    !data.safetyPreparedSafely ||
    !data.safetyAllergensListed ||
    !data.safetyAuthorizedToDonate
  ) {
    res.status(400).json({
      error: "All three safety checklist confirmations are required before posting.",
    });
    return;
  }

  const pickupDeadlineDate = new Date(data.pickupDeadline);
  const cookedAtDate = new Date(data.cookedAt);
  if (Number.isNaN(pickupDeadlineDate.getTime()) || Number.isNaN(cookedAtDate.getTime())) {
    res.status(400).json({ error: "Invalid pickup deadline or cooked time." });
    return;
  }

  let platesPerTray: number | null = null;
  let totalPlates = data.quantity;
  if (data.unit === "trays") {
    platesPerTray = data.platesPerTray && data.platesPerTray > 0 ? data.platesPerTray : 15;
    totalPlates = data.quantity * platesPerTray;
  }

  const initialStatus =
    pickupDeadlineDate.getTime() <= Date.now() ? "expired" : "available";

  try {
    const [created] = await db
      .insert(foodPostsTable)
      .values({
        hostId: user.id,
        dishName: data.dishName.trim(),
        eventType: data.eventType,
        quantity: data.quantity,
        unit: data.unit,
        platesPerTray,
        totalPlates,
        platesRemaining: totalPlates,
        pickupDeadline: pickupDeadlineDate,
        cookedAt: cookedAtDate,
        storageMethod: data.storageMethod,
        allergens: data.allergens,
        isHalal: data.isHalal,
        isVegetarian: data.isVegetarian,
        pickupNotes: data.pickupNotes?.trim() || null,
        photoDataUrl: data.photoDataUrl || null,
        safetyPreparedSafely: data.safetyPreparedSafely,
        safetyAllergensListed: data.safetyAllergensListed,
        safetyAuthorizedToDonate: data.safetyAuthorizedToDonate,
        status: initialStatus,
        openToAllAt: null,
        isSample: false,
      })
      .returning();

    if (data.savePickupNotes && data.pickupNotes?.trim()) {
      await db
        .update(usersTable)
        .set({ savedPickupNotes: data.pickupNotes.trim() })
        .where(eq(usersTable.id, user.id));
    }

    if (initialStatus === "available") {
      await runAutoOfferWaterfall(created, user);
    }

    const [fresh] = await db
      .select()
      .from(foodPostsTable)
      .where(eq(foodPostsTable.id, created.id))
      .limit(1);

    const [hydrated] = await hydratePostsForHost([fresh ?? created]);
    res.status(201).json(hydrated);
  } catch (err) {
    req.log.error({ err }, "Error creating food post");
    res.status(500).json({ error: "Failed to publish food post." });
  }
});

router.get("/open-tables", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    await ensureFreshSampleData();
    await processWaterfallTimers();
    const now = new Date();

    const rows = await db
      .select({
        post: foodPostsTable,
        host: usersTable,
      })
      .from(foodPostsTable)
      .innerJoin(usersTable, eq(foodPostsTable.hostId, usersTable.id))
      .where(
        and(
          isNotNull(foodPostsTable.openTableAt),
          ne(foodPostsTable.openTableStatus, "all_gone"),
          inArray(foodPostsTable.status, ["available", "partly_claimed"]),
          gt(foodPostsTable.platesRemaining, 0),
          gt(foodPostsTable.pickupDeadline, now),
        ),
      )
      .orderBy(foodPostsTable.pickupDeadline);

    const tables = rows.map(({ post, host }) => ({
      id: post.id,
      dishName: post.dishName,
      eventType: post.eventType,
      platesRemaining: post.platesRemaining,
      totalPlates: post.totalPlates,
      pickupDeadline: post.pickupDeadline.toISOString(),
      cookedAt: post.cookedAt.toISOString(),
      storageMethod: post.storageMethod,
      allergens: post.allergens ?? [],
      isHalal: post.isHalal,
      isVegetarian: post.isVegetarian,
      pickupNotes: post.pickupNotes ?? null,
      photoDataUrl: post.photoDataUrl ?? null,
      openTableAt: post.openTableAt!.toISOString(),
      openTableStatus: (post.openTableStatus ?? "plenty") as
        | "plenty"
        | "running_low"
        | "almost_gone"
        | "all_gone",
      openTableUpdatedAt: (
        post.openTableUpdatedAt ?? post.openTableAt!
      ).toISOString(),
      openTableCountUpdated: Boolean(post.openTableCountUpdated),
      onMyWayCount: post.onMyWayCount ?? 0,
      isSample: Boolean(post.isSample),
      hostName: host.organizationName,
      hostType: host.hostType ?? null,
      hostAddress: host.address,
      hostLatitude: host.latitude ?? null,
      hostLongitude: host.longitude ?? null,
    }));

    res.json({ count: tables.length, tables });
  } catch (err) {
    req.log.error({ err }, "Error listing open tables");
    res.status(500).json({ error: "Failed to load open tables." });
  }
});

router.post("/open-tables/:id/on-my-way", async (req, res) => {
  const parsed = MarkOpenTableOnMyWayParams.safeParse({
    id: Number(req.params.id),
  });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid open table ID." });
    return;
  }

  try {
    const now = new Date();
    const [updated] = await db
      .update(foodPostsTable)
      .set({
        onMyWayCount: sql`${foodPostsTable.onMyWayCount} + 1`,
      })
      .where(
        and(
          eq(foodPostsTable.id, parsed.data.id),
          isNotNull(foodPostsTable.openTableAt),
          ne(foodPostsTable.openTableStatus, "all_gone"),
          gt(foodPostsTable.platesRemaining, 0),
          gt(foodPostsTable.pickupDeadline, now),
        ),
      )
      .returning({ onMyWayCount: foodPostsTable.onMyWayCount });

    if (!updated) {
      res.status(404).json({ error: "This open table is no longer available." });
      return;
    }

    res.json({ onMyWayCount: updated.onMyWayCount });
  } catch (err) {
    req.log.error({ err }, "Error incrementing on-my-way count");
    res.status(500).json({ error: "Could not record that you're on your way." });
  }
});

router.post("/posts/:id/open-table", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  const parsed = OpenPostToCommunityParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid post ID." });
    return;
  }

  try {
    const [existing] = await db
      .select()
      .from(foodPostsTable)
      .where(
        and(
          eq(foodPostsTable.id, parsed.data.id),
          eq(foodPostsTable.hostId, user.id),
        ),
      )
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "Food post not found." });
      return;
    }

    if (existing.platesRemaining <= 0) {
      res.status(400).json({ error: "No unclaimed plates left to open." });
      return;
    }

    const now = new Date();
    const [updated] = await db
      .update(foodPostsTable)
      .set({
        openTableAt: existing.openTableAt ?? now,
        openToAllAt: existing.openToAllAt ?? now,
        openTableStatus: "plenty",
        openTableUpdatedAt: now,
      })
      .where(eq(foodPostsTable.id, existing.id))
      .returning();

    const [hydrated] = await hydratePostsForHost([updated]);
    res.json(hydrated);
  } catch (err) {
    req.log.error({ err }, "Error opening post to community");
    res.status(500).json({ error: "Failed to open table to the community." });
  }
});

router.post("/posts/:id/open-table-adjust", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  const paramsParsed = AdjustOpenTablePlatesParams.safeParse({
    id: Number(req.params.id),
  });
  const bodyParsed = AdjustOpenTablePlatesBody.safeParse(req.body);
  if (!paramsParsed.success || !bodyParsed.success) {
    res.status(400).json({ error: "Invalid adjustment." });
    return;
  }

  try {
    const [existing] = await db
      .select()
      .from(foodPostsTable)
      .where(
        and(
          eq(foodPostsTable.id, paramsParsed.data.id),
          eq(foodPostsTable.hostId, user.id),
        ),
      )
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "Food post not found." });
      return;
    }

    const now = new Date();
    const isAllGone =
      Boolean(bodyParsed.data.allGone) ||
      bodyParsed.data.status === "all_gone";

    if (isAllGone) {
      await db
        .update(foodPostsTable)
        .set({
          walkInPlatesTaken:
            (existing.walkInPlatesTaken ?? 0) + existing.platesRemaining,
          openTableStatus: "all_gone",
          openTableUpdatedAt: now,
          onMyWayCount: 0,
        })
        .where(eq(foodPostsTable.id, existing.id));

      await recalculatePostStatus(existing.id);
    } else if (bodyParsed.data.status) {
      await db
        .update(foodPostsTable)
        .set({
          openTableStatus: bodyParsed.data.status,
          openTableUpdatedAt: now,
        })
        .where(eq(foodPostsTable.id, existing.id));
    } else if (
      bodyParsed.data.decrement !== undefined &&
      bodyParsed.data.decrement !== null
    ) {
      const addTaken = Math.min(
        existing.platesRemaining,
        Math.max(0, bodyParsed.data.decrement),
      );
      const hitsZero = existing.platesRemaining - addTaken <= 0;

      await db
        .update(foodPostsTable)
        .set({
          walkInPlatesTaken: (existing.walkInPlatesTaken ?? 0) + addTaken,
          openTableCountUpdated: true,
          openTableUpdatedAt: now,
          ...(hitsZero ? { openTableStatus: "all_gone", onMyWayCount: 0 } : {}),
        })
        .where(eq(foodPostsTable.id, existing.id));

      await recalculatePostStatus(existing.id);
    }

    const [fresh] = await db
      .select()
      .from(foodPostsTable)
      .where(eq(foodPostsTable.id, existing.id))
      .limit(1);

    const [hydrated] = await hydratePostsForHost([fresh ?? existing]);
    res.json(hydrated);
  } catch (err) {
    req.log.error({ err }, "Error adjusting open table plates");
    res.status(500).json({ error: "Failed to update open table." });
  }
});

router.post("/posts/:id/skip-wait", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  const parsed = SkipOfferWaitParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid post ID." });
    return;
  }

  try {
    const existing = await db
      .select()
      .from(foodPostsTable)
      .where(
        and(
          eq(foodPostsTable.id, parsed.data.id),
          eq(foodPostsTable.hostId, user.id),
        ),
      )
      .limit(1);

    if (!existing[0]) {
      res.status(404).json({ error: "Food post not found." });
      return;
    }

    const now = new Date();
    await db
      .update(foodOffersTable)
      .set({ status: "expired" })
      .where(
        and(
          eq(foodOffersTable.postId, existing[0].id),
          eq(foodOffersTable.status, "pending"),
        ),
      );

    await db
      .update(foodPostsTable)
      .set({ openToAllAt: now })
      .where(eq(foodPostsTable.id, existing[0].id));

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Error skipping offer wait");
    res.status(500).json({ error: "Failed to open post to all receivers." });
  }
});

router.get("/posts/:id", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  const parsed = GetFoodPostParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid post ID." });
    return;
  }

  try {
    await processWaterfallTimers();
    const rows = await db
      .select()
      .from(foodPostsTable)
      .where(eq(foodPostsTable.id, parsed.data.id))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: "Food post not found." });
      return;
    }

    const [hydrated] = await hydratePostsForHost([rows[0]]);
    res.json(hydrated);
  } catch (err) {
    req.log.error({ err }, "Error fetching food post");
    res.status(500).json({ error: "Failed to load food post." });
  }
});

router.patch("/posts/:id/status", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  const paramsParsed = UpdateFoodPostStatusParams.safeParse({
    id: Number(req.params.id),
  });
  const bodyParsed = UpdateFoodPostStatusBody.safeParse(req.body);
  if (!paramsParsed.success || !bodyParsed.success) {
    res.status(400).json({ error: "Invalid status update." });
    return;
  }

  try {
    const existing = await db
      .select()
      .from(foodPostsTable)
      .where(
        and(
          eq(foodPostsTable.id, paramsParsed.data.id),
          eq(foodPostsTable.hostId, user.id),
        ),
      )
      .limit(1);

    if (!existing[0]) {
      res.status(404).json({ error: "Food post not found." });
      return;
    }

    let nextPlatesRemaining = existing[0].platesRemaining;
    if (bodyParsed.data.platesRemaining !== undefined && bodyParsed.data.platesRemaining !== null) {
      nextPlatesRemaining = Math.max(0, Math.min(existing[0].totalPlates, bodyParsed.data.platesRemaining));
    } else if (bodyParsed.data.status === "picked_up" || bodyParsed.data.status === "fully_claimed") {
      nextPlatesRemaining = 0;
    }

    const [updated] = await db
      .update(foodPostsTable)
      .set({
        status: bodyParsed.data.status,
        platesRemaining: nextPlatesRemaining,
      })
      .where(eq(foodPostsTable.id, existing[0].id))
      .returning();

    const [hydrated] = await hydratePostsForHost([updated]);
    res.json(hydrated);
  } catch (err) {
    req.log.error({ err }, "Error updating food post status");
    res.status(500).json({ error: "Failed to update post status." });
  }
});

router.delete("/posts/:id", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  const parsed = DeleteFoodPostParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid post ID." });
    return;
  }

  try {
    const deleted = await db
      .delete(foodPostsTable)
      .where(
        and(
          eq(foodPostsTable.id, parsed.data.id),
          eq(foodPostsTable.hostId, user.id),
        ),
      )
      .returning({ id: foodPostsTable.id });

    if (deleted.length === 0) {
      res.status(404).json({ error: "Food post not found." });
      return;
    }

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Error deleting food post");
    res.status(500).json({ error: "Failed to delete post." });
  }
});

export default router;
