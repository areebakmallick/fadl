import { Router, type IRouter } from "express";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, foodPostsTable, usersTable, type FoodPostRow } from "@workspace/db";
import {
  CreateFoodPostBody,
  GetFoodPostParams,
  DeleteFoodPostParams,
  UpdateFoodPostStatusParams,
  UpdateFoodPostStatusBody,
} from "@workspace/api-zod";
import { getSessionUser } from "../lib/auth";
import { expireOverduePosts } from "../lib/expiration";
import { haversineKm } from "../lib/geo";

const router: IRouter = Router();

function serializePost(row: FoodPostRow) {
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
    isSample: row.isSample,
    createdAt: row.createdAt.toISOString(),
  };
}

router.get("/posts/mine", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  try {
    await expireOverduePosts();

    const rows = await db
      .select()
      .from(foodPostsTable)
      .where(eq(foodPostsTable.hostId, user.id))
      .orderBy(desc(foodPostsTable.createdAt));

    const nowMs = Date.now();
    const eighteenHoursAgo = nowMs - 18 * 60 * 60 * 1000;

    const tonightPosts: ReturnType<typeof serializePost>[] = [];
    const pastPosts: ReturnType<typeof serializePost>[] = [];

    for (const row of rows) {
      const serialized = serializePost(row);
      const isRecentNonSample =
        !row.isSample &&
        (row.createdAt.getTime() >= eighteenHoursAgo ||
          row.pickupDeadline.getTime() > nowMs ||
          row.status === "available" ||
          row.status === "partly_claimed" ||
          row.status === "fully_claimed");

      if (isRecentNonSample) {
        tonightPosts.push(serialized);
      } else {
        pastPosts.push(serialized);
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
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  try {
    await expireOverduePosts();

    const rows = await db
      .select({
        post: foodPostsTable,
        host: usersTable,
      })
      .from(foodPostsTable)
      .innerJoin(usersTable, eq(foodPostsTable.hostId, usersTable.id))
      .where(
        inArray(foodPostsTable.status, ["available", "partly_claimed"]),
      )
      .orderBy(foodPostsTable.pickupDeadline);

    const maxDist = user.maxTravelDistanceKm ?? null;

    const posts = rows.map(({ post, host }) => {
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

      return {
        ...serializePost(post),
        hostName: host.organizationName,
        hostType: host.hostType ?? null,
        hostAddress: host.address,
        hostContactName: host.contactName,
        hostContactPhone: host.contactPhone,
        hostLatitude: host.latitude ?? null,
        hostLongitude: host.longitude ?? null,
        distanceKm,
        withinRange,
      };
    });

    posts.sort((a, b) => {
      if (a.distanceKm !== null && b.distanceKm !== null) {
        return a.distanceKm - b.distanceKm;
      }
      return 0;
    });

    res.json({
      posts,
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
        isSample: false,
      })
      .returning();

    if (data.savePickupNotes && data.pickupNotes?.trim()) {
      await db
        .update(usersTable)
        .set({ savedPickupNotes: data.pickupNotes.trim() })
        .where(eq(usersTable.id, user.id));
    }

    res.status(201).json(serializePost(created));
  } catch (err) {
    req.log.error({ err }, "Error creating food post");
    res.status(500).json({ error: "Failed to publish food post." });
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
    await expireOverduePosts();
    const rows = await db
      .select()
      .from(foodPostsTable)
      .where(eq(foodPostsTable.id, parsed.data.id))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: "Food post not found." });
      return;
    }

    res.json(serializePost(rows[0]));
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

    res.json(serializePost(updated));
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
