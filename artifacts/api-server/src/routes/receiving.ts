import crypto from "crypto";
import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import {
  db,
  foodClaimsTable,
  foodOffersTable,
  foodPostsTable,
  standingClaimsTable,
  usersTable,
  type StandingClaimRow,
} from "@workspace/db";
import {
  ClaimFoodPostBody,
  ClaimFoodPostParams,
  ConfirmClaimPickupBody,
  ConfirmClaimPickupParams,
  DeclineOfferParams,
  RateClaimPickupBody,
  RateClaimPickupParams,
  UpsertStandingClaimBody,
} from "@workspace/api-zod";
import { getSessionUser } from "../lib/auth";
import { haversineKm } from "../lib/geo";
import { processWaterfallTimers, recalculatePostStatus } from "../lib/waterfall";

const router: IRouter = Router();

function serializeStandingClaim(row: StandingClaimRow) {
  return {
    id: row.id,
    receiverId: row.receiverId,
    active: row.active,
    maxPlates: row.maxPlates,
    pickupWithinMinutes: row.pickupWithinMinutes,
    maxDistanceKm: row.maxDistanceKm,
    excludeAllergens: (row.excludeAllergens ?? []) as Array<
      "nuts" | "dairy" | "gluten" | "eggs" | "seafood" | "sesame"
    >,
    eventTypes: (row.eventTypes ?? []) as Array<
      | "iftar"
      | "eid_event"
      | "community_dinner"
      | "wedding_walima"
      | "conference"
      | "other"
    >,
    halalOnly: row.halalOnly,
    vegetarianOnly: row.vegetarianOnly,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function generatePickupCode(): string {
  return String(crypto.randomInt(1000, 10000));
}

router.get("/standing-claim", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  try {
    const rows = await db
      .select()
      .from(standingClaimsTable)
      .where(eq(standingClaimsTable.receiverId, user.id))
      .limit(1);

    res.json({
      standingClaim: rows[0] ? serializeStandingClaim(rows[0]) : null,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching standing claim");
    res.status(500).json({ error: "Failed to load standing claim." });
  }
});

router.put("/standing-claim", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  if (user.role !== "receiver" && user.role !== "both") {
    res.status(403).json({ error: "Only receivers can set standing claims." });
    return;
  }

  const parsed = UpsertStandingClaimBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid standing claim." });
    return;
  }

  const data = parsed.data;
  const now = new Date();

  try {
    const existing = await db
      .select()
      .from(standingClaimsTable)
      .where(eq(standingClaimsTable.receiverId, user.id))
      .limit(1);

    if (existing[0]) {
      const [updated] = await db
        .update(standingClaimsTable)
        .set({
          active: data.active,
          maxPlates: data.maxPlates,
          pickupWithinMinutes: data.pickupWithinMinutes,
          maxDistanceKm: data.maxDistanceKm,
          excludeAllergens: data.excludeAllergens,
          eventTypes: data.eventTypes,
          halalOnly: data.halalOnly,
          vegetarianOnly: data.vegetarianOnly,
          updatedAt: now,
        })
        .where(eq(standingClaimsTable.id, existing[0].id))
        .returning();

      res.json(serializeStandingClaim(updated));
      return;
    }

    const [created] = await db
      .insert(standingClaimsTable)
      .values({
        receiverId: user.id,
        active: data.active,
        minPlates: 1,
        maxPlates: data.maxPlates,
        pickupWithinMinutes: data.pickupWithinMinutes,
        maxDistanceKm: data.maxDistanceKm,
        excludeAllergens: data.excludeAllergens,
        eventTypes: data.eventTypes,
        halalOnly: data.halalOnly,
        vegetarianOnly: data.vegetarianOnly,
        updatedAt: now,
      })
      .returning();

    res.json(serializeStandingClaim(created));
  } catch (err) {
    req.log.error({ err }, "Error saving standing claim");
    res.status(500).json({ error: "Failed to save standing claim." });
  }
});

router.post("/offers/:id/decline", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  const parsed = DeclineOfferParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid offer ID." });
    return;
  }

  try {
    const rows = await db
      .select()
      .from(foodOffersTable)
      .where(
        and(
          eq(foodOffersTable.id, parsed.data.id),
          eq(foodOffersTable.receiverId, user.id),
          eq(foodOffersTable.status, "pending"),
        ),
      )
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: "Offer not found or already closed." });
      return;
    }

    const offer = rows[0];
    await db
      .update(foodOffersTable)
      .set({ status: "declined" })
      .where(eq(foodOffersTable.id, offer.id));

    // Open unclaimed plates to all receivers within range immediately on decline
    await db
      .update(foodPostsTable)
      .set({ openToAllAt: new Date() })
      .where(eq(foodPostsTable.id, offer.postId));

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Error declining offer");
    res.status(500).json({ error: "Failed to decline offer." });
  }
});

router.post("/posts/:id/claim", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  if (user.role !== "receiver" && user.role !== "both") {
    res.status(403).json({ error: "Only receiver accounts can claim food." });
    return;
  }

  const paramsParsed = ClaimFoodPostParams.safeParse({ id: Number(req.params.id) });
  const bodyParsed = ClaimFoodPostBody.safeParse(req.body);
  if (!paramsParsed.success || !bodyParsed.success) {
    res.status(400).json({ error: "Please choose how many plates to claim." });
    return;
  }

  try {
    await processWaterfallTimers();

    const rows = await db
      .select({
        post: foodPostsTable,
        host: usersTable,
      })
      .from(foodPostsTable)
      .innerJoin(usersTable, eq(foodPostsTable.hostId, usersTable.id))
      .where(eq(foodPostsTable.id, paramsParsed.data.id))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: "Food post not found." });
      return;
    }

    const { post, host } = rows[0];

    if (post.hostId === user.id) {
      res.status(400).json({ error: "You cannot claim your own food post." });
      return;
    }

    if (
      (post.status !== "available" && post.status !== "partly_claimed") ||
      post.platesRemaining <= 0
    ) {
      res.status(400).json({ error: "This food post is no longer available." });
      return;
    }

    const pendingOffers = await db
      .select()
      .from(foodOffersTable)
      .where(
        and(
          eq(foodOffersTable.postId, post.id),
          eq(foodOffersTable.receiverId, user.id),
          eq(foodOffersTable.status, "pending"),
        ),
      )
      .limit(1);

    const myOffer = pendingOffers[0] ?? null;

    if (!myOffer && post.openToAllAt === null) {
      res.status(400).json({
        error: "This post is currently in an exclusive offer window for another receiver.",
      });
      return;
    }

    const platesClaimed = bodyParsed.data.platesClaimed;
    if (platesClaimed > post.platesRemaining) {
      res.status(400).json({
        error: `Only ${post.platesRemaining} plates are left to claim.`,
      });
      return;
    }

    const pickupCode = generatePickupCode();
    const [claim] = await db
      .insert(foodClaimsTable)
      .values({
        postId: post.id,
        receiverId: user.id,
        platesClaimed,
        pickupCode,
        status: "claimed",
      })
      .returning();

    if (myOffer) {
      await db
        .update(foodOffersTable)
        .set({ status: "accepted" })
        .where(eq(foodOffersTable.id, myOffer.id));
    }

    const newRemaining = post.platesRemaining - platesClaimed;

    // Check if any other pending offers remain; if not and plates remain, open to all
    const remainingPending = await db
      .select({ id: foodOffersTable.id })
      .from(foodOffersTable)
      .where(
        and(
          eq(foodOffersTable.postId, post.id),
          eq(foodOffersTable.status, "pending"),
        ),
      )
      .limit(1);

    const openToAllAt =
      post.openToAllAt ?? (newRemaining > 0 && remainingPending.length === 0 ? new Date() : null);

    if (openToAllAt && !post.openToAllAt) {
      await db
        .update(foodPostsTable)
        .set({ openToAllAt })
        .where(eq(foodPostsTable.id, post.id));
    }

    await recalculatePostStatus(post.id);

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

    res.status(201).json({
      id: claim.id,
      postId: post.id,
      dishName: post.dishName,
      eventType: post.eventType,
      photoDataUrl: post.photoDataUrl ?? null,
      platesClaimed: claim.platesClaimed,
      pickupCode: claim.pickupCode,
      status: claim.status,
      claimedAt: claim.claimedAt.toISOString(),
      pickedUpAt: claim.pickedUpAt ? claim.pickedUpAt.toISOString() : null,
      rating: claim.rating ?? null,
      ratingNote: claim.ratingNote ?? null,
      pickupDeadline: post.pickupDeadline.toISOString(),
      storageMethod: post.storageMethod,
      hostName: host.organizationName,
      hostAddress: host.address,
      hostContactName: host.contactName,
      hostContactPhone: host.contactPhone,
      hostLatitude: host.latitude ?? null,
      hostLongitude: host.longitude ?? null,
      pickupNotes: post.pickupNotes ?? null,
      distanceKm,
    });
  } catch (err) {
    req.log.error({ err }, "Error claiming food post");
    res.status(500).json({ error: "Failed to claim food." });
  }
});

router.get("/claims/mine", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  try {
    await processWaterfallTimers();

    const rows = await db
      .select({
        claim: foodClaimsTable,
        post: foodPostsTable,
        host: usersTable,
      })
      .from(foodClaimsTable)
      .innerJoin(foodPostsTable, eq(foodClaimsTable.postId, foodPostsTable.id))
      .innerJoin(usersTable, eq(foodPostsTable.hostId, usersTable.id))
      .where(eq(foodClaimsTable.receiverId, user.id))
      .orderBy(desc(foodClaimsTable.claimedAt));

    const results = rows.map(({ claim, post, host }) => {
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

      return {
        id: claim.id,
        postId: post.id,
        dishName: post.dishName,
        eventType: post.eventType,
        photoDataUrl: post.photoDataUrl ?? null,
        platesClaimed: claim.platesClaimed,
        pickupCode: claim.pickupCode,
        status: claim.status,
        claimedAt: claim.claimedAt.toISOString(),
        pickedUpAt: claim.pickedUpAt ? claim.pickedUpAt.toISOString() : null,
        rating: claim.rating ?? null,
        ratingNote: claim.ratingNote ?? null,
        pickupDeadline: post.pickupDeadline.toISOString(),
        storageMethod: post.storageMethod,
        hostName: host.organizationName,
        hostAddress: host.address,
        hostContactName: host.contactName,
        hostContactPhone: host.contactPhone,
        hostLatitude: host.latitude ?? null,
        hostLongitude: host.longitude ?? null,
        pickupNotes: post.pickupNotes ?? null,
        distanceKm,
      };
    });

    res.json(results);
  } catch (err) {
    req.log.error({ err }, "Error listing receiver claims");
    res.status(500).json({ error: "Failed to load your pickups." });
  }
});

router.post("/claims/:id/confirm-pickup", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  const paramsParsed = ConfirmClaimPickupParams.safeParse({
    id: Number(req.params.id),
  });
  const bodyParsed = ConfirmClaimPickupBody.safeParse(req.body);
  if (!paramsParsed.success || !bodyParsed.success) {
    res.status(400).json({ error: "Please enter the 4-digit pickup code." });
    return;
  }

  try {
    const rows = await db
      .select({
        claim: foodClaimsTable,
        post: foodPostsTable,
        receiver: usersTable,
      })
      .from(foodClaimsTable)
      .innerJoin(foodPostsTable, eq(foodClaimsTable.postId, foodPostsTable.id))
      .innerJoin(usersTable, eq(foodClaimsTable.receiverId, usersTable.id))
      .where(eq(foodClaimsTable.id, paramsParsed.data.id))
      .limit(1);

    if (!rows[0] || rows[0].post.hostId !== user.id) {
      res.status(404).json({ error: "Claim not found." });
      return;
    }

    const { claim, post, receiver } = rows[0];

    if (claim.status === "picked_up") {
      res.status(400).json({ error: "This pickup has already been confirmed." });
      return;
    }
    if (claim.status !== "claimed") {
      res.status(400).json({ error: "This claim is no longer active." });
      return;
    }

    if (bodyParsed.data.pickupCode.trim() !== claim.pickupCode) {
      res.status(400).json({
        error: "That 4-digit code doesn't match. Ask the driver to check My pickups.",
      });
      return;
    }

    const now = new Date();
    const [updated] = await db
      .update(foodClaimsTable)
      .set({ status: "picked_up", pickedUpAt: now })
      .where(eq(foodClaimsTable.id, claim.id))
      .returning();

    await recalculatePostStatus(post.id);

    res.json({
      id: updated.id,
      receiverId: updated.receiverId,
      receiverName: receiver.organizationName,
      receiverType: receiver.receiverType ?? null,
      receiverVerified: receiver.verified,
      platesClaimed: updated.platesClaimed,
      pickupCode: updated.pickupCode,
      status: updated.status,
      claimedAt: updated.claimedAt.toISOString(),
      pickedUpAt: updated.pickedUpAt ? updated.pickedUpAt.toISOString() : null,
      rating: updated.rating ?? null,
      ratingNote: updated.ratingNote ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "Error confirming claim pickup");
    res.status(500).json({ error: "Failed to confirm pickup." });
  }
});

router.post("/claims/:id/rate", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  const paramsParsed = RateClaimPickupParams.safeParse({
    id: Number(req.params.id),
  });
  const bodyParsed = RateClaimPickupBody.safeParse(req.body);
  if (!paramsParsed.success || !bodyParsed.success) {
    res.status(400).json({ error: "Please select a rating." });
    return;
  }

  try {
    const rows = await db
      .select({
        claim: foodClaimsTable,
        post: foodPostsTable,
        host: usersTable,
      })
      .from(foodClaimsTable)
      .innerJoin(foodPostsTable, eq(foodClaimsTable.postId, foodPostsTable.id))
      .innerJoin(usersTable, eq(foodPostsTable.hostId, usersTable.id))
      .where(
        and(
          eq(foodClaimsTable.id, paramsParsed.data.id),
          eq(foodClaimsTable.receiverId, user.id),
        ),
      )
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: "Claim not found." });
      return;
    }

    const { claim, post, host } = rows[0];
    if (claim.status !== "picked_up") {
      res.status(400).json({ error: "You can rate a pickup once it is confirmed." });
      return;
    }

    const [updated] = await db
      .update(foodClaimsTable)
      .set({
        rating: bodyParsed.data.rating,
        ratingNote: bodyParsed.data.note?.trim() || null,
        ratedAt: new Date(),
      })
      .where(eq(foodClaimsTable.id, claim.id))
      .returning();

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

    res.json({
      id: updated.id,
      postId: post.id,
      dishName: post.dishName,
      eventType: post.eventType,
      photoDataUrl: post.photoDataUrl ?? null,
      platesClaimed: updated.platesClaimed,
      pickupCode: updated.pickupCode,
      status: updated.status,
      claimedAt: updated.claimedAt.toISOString(),
      pickedUpAt: updated.pickedUpAt ? updated.pickedUpAt.toISOString() : null,
      rating: updated.rating ?? null,
      ratingNote: updated.ratingNote ?? null,
      pickupDeadline: post.pickupDeadline.toISOString(),
      storageMethod: post.storageMethod,
      hostName: host.organizationName,
      hostAddress: host.address,
      hostContactName: host.contactName,
      hostContactPhone: host.contactPhone,
      hostLatitude: host.latitude ?? null,
      hostLongitude: host.longitude ?? null,
      pickupNotes: post.pickupNotes ?? null,
      distanceKm,
    });
  } catch (err) {
    req.log.error({ err }, "Error rating pickup");
    res.status(500).json({ error: "Failed to save feedback." });
  }
});

export default router;
