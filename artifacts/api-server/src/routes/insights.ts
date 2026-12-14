import { Router, type IRouter } from "express";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import {
  db,
  foodClaimsTable,
  foodPostsTable,
  nightlyWasteLogsTable,
  usersTable,
  type NightlyWasteLogRow,
} from "@workspace/db";
import {
  CreateNightlyWasteLogBody,
  UpdateCostPerPlateBody,
} from "@workspace/api-zod";
import { getSessionUser } from "../lib/auth";

const router: IRouter = Router();

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const DAY_PLURALS = [
  "Sundays",
  "Mondays",
  "Tuesdays",
  "Wednesdays",
  "Thursdays",
  "Fridays",
  "Saturdays",
] as const;

function parseDayOfWeek(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0)).getUTCDay();
}

function serializeLog(row: NightlyWasteLogRow) {
  return {
    id: row.id,
    eventDate: row.eventDate,
    eventType: row.eventType as
      | "iftar"
      | "eid_event"
      | "community_dinner"
      | "wedding_walima"
      | "conference"
      | "other",
    platesCooked: row.platesCooked,
    platesServed: row.platesServed,
    platesLeftover: row.platesLeftover,
    rescuedByOrgs: row.rescuedByOrgs,
    rescuedByOpenTable: row.rescuedByOpenTable,
    wastedPlates: row.wastedPlates,
    isSample: row.isSample,
    notes: row.notes ?? null,
  };
}

function computeOvercookPct(cooked: number, served: number): number {
  if (served <= 0) return 0;
  return Math.max(0, Math.round(((cooked - served) / served) * 100));
}

router.get("/impact", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const [logs, posts, pickedClaims, receiverUsers] = await Promise.all([
      db.select().from(nightlyWasteLogsTable),
      db
        .select({
          id: foodPostsTable.id,
          totalPlates: foodPostsTable.totalPlates,
          status: foodPostsTable.status,
          openTableAt: foodPostsTable.openTableAt,
          walkInPlatesTaken: foodPostsTable.walkInPlatesTaken,
          isSample: foodPostsTable.isSample,
        })
        .from(foodPostsTable),
      db
        .select({
          receiverId: foodClaimsTable.receiverId,
          platesClaimed: foodClaimsTable.platesClaimed,
          status: foodClaimsTable.status,
        })
        .from(foodClaimsTable)
        .where(inArray(foodClaimsTable.status, ["claimed", "picked_up"])),
      db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(inArray(usersTable.role, ["receiver", "both"])),
    ]);

    const logsRescued = logs.reduce(
      (sum, l) => sum + l.rescuedByOrgs + l.rescuedByOpenTable,
      0,
    );
    const liveClaimsRescued = pickedClaims.reduce(
      (sum, c) => sum + c.platesClaimed,
      0,
    );
    const liveWalkInsRescued = posts.reduce(
      (sum, p) => sum + (p.walkInPlatesTaken ?? 0),
      0,
    );
    const samplePickedUpPosts = posts
      .filter((p) => p.isSample && p.status === "picked_up")
      .reduce((sum, p) => sum + p.totalPlates, 0);

    const platesRescued =
      logsRescued + liveClaimsRescued + liveWalkInsRescued + samplePickedUpPosts;

    const orgIds = new Set<number>([
      ...receiverUsers.map((u) => u.id),
      ...pickedClaims.map((c) => c.receiverId),
    ]);

    const liveOpenTables = posts.filter((p) => p.openTableAt !== null).length;
    const loggedOpenTableNights = logs.filter(
      (l) => l.rescuedByOpenTable > 0,
    ).length;

    const includesSampleData =
      logs.some((l) => l.isSample) || posts.some((p) => p.isSample);

    res.json({
      platesRescued,
      organizationsServed: orgIds.size,
      openTablesShared: liveOpenTables + loggedOpenTableNights,
      estimatedMealsSaved: platesRescued,
      includesSampleData,
    });
  } catch (err) {
    req.log.error({ err }, "Error computing impact stats");
    res.status(500).json({ error: "Failed to load impact stats." });
  }
});

router.get("/insights", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }
  if (user.role !== "host" && user.role !== "both") {
    res.status(403).json({ error: "Waste insights are available to host accounts." });
    return;
  }

  try {
    const [logs, tonightPosts] = await Promise.all([
      db
        .select()
        .from(nightlyWasteLogsTable)
        .where(eq(nightlyWasteLogsTable.hostId, user.id))
        .orderBy(asc(nightlyWasteLogsTable.eventDate)),
      db
        .select({
          totalPlates: foodPostsTable.totalPlates,
          isSample: foodPostsTable.isSample,
        })
        .from(foodPostsTable)
        .where(
          and(
            eq(foodPostsTable.hostId, user.id),
            eq(foodPostsTable.isSample, false),
            gte(
              foodPostsTable.createdAt,
              new Date(Date.now() - 18 * 60 * 60 * 1000),
            ),
          ),
        ),
    ]);

    const todayPrefillLeftover = tonightPosts.reduce(
      (sum, p) => sum + p.totalPlates,
      0,
    );
    const costPerPlateCad = Number(user.costPerPlateCad ?? 8);
    const hasSampleData = logs.some((l) => l.isSample);

    // Group by day of week (Mon..Sun display order: 1,2,3,4,5,6,0)
    const buckets = new Map<number, NightlyWasteLogRow[]>();
    for (const log of logs) {
      const dow = parseDayOfWeek(log.eventDate);
      const arr = buckets.get(dow) ?? [];
      arr.push(log);
      buckets.set(dow, arr);
    }

    const displayOrder = [1, 2, 3, 4, 5, 6, 0];
    const dayOfWeek = displayOrder
      .map((dow) => {
        const items = buckets.get(dow) ?? [];
        if (items.length === 0) return null;
        const sumCooked = items.reduce((s, x) => s + x.platesCooked, 0);
        const sumServed = items.reduce((s, x) => s + x.platesServed, 0);
        const avgCooked = Math.round(sumCooked / items.length);
        const avgServed = Math.round(sumServed / items.length);
        return {
          dayIndex: dow,
          dayName: DAY_NAMES[dow],
          nightsCount: items.length,
          avgCooked,
          avgServed,
          overcookPct: computeOvercookPct(sumCooked, sumServed),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    // Plain-English over-cooking summary
    const plainEnglishSummary: string[] = [];
    const fridays = buckets.get(5) ?? [];
    if (fridays.length > 0) {
      const pct = computeOvercookPct(
        fridays.reduce((s, x) => s + x.platesCooked, 0),
        fridays.reduce((s, x) => s + x.platesServed, 0),
      );
      plainEnglishSummary.push(
        `Fridays: you cook ~${pct}% more than you serve.`,
      );
    }

    const weekends = [...(buckets.get(6) ?? []), ...(buckets.get(0) ?? [])];
    if (weekends.length > 0) {
      const pct = computeOvercookPct(
        weekends.reduce((s, x) => s + x.platesCooked, 0),
        weekends.reduce((s, x) => s + x.platesServed, 0),
      );
      plainEnglishSummary.push(
        `Weekends (Sat–Sun): you cook ~${pct}% more than you serve.`,
      );
    }

    const weeknights = [1, 2, 3, 4].flatMap((d) => buckets.get(d) ?? []);
    if (weeknights.length > 0) {
      const pct = computeOvercookPct(
        weeknights.reduce((s, x) => s + x.platesCooked, 0),
        weeknights.reduce((s, x) => s + x.platesServed, 0),
      );
      plainEnglishSummary.push(
        `Weeknights (Mon–Thu): ~${pct}% more than you serve.`,
      );
    }

    // Cooking suggestion based on last 3 occurrences of the highest-overcook day
    let suggestion: {
      dayNamePlural: string;
      sampleCount: number;
      currentAvgCooked: number;
      suggestedCooked: number;
      platesSaved: number;
      estimatedSavingsCad: number;
      message: string;
    } | null = null;

    let bestCandidate: { dow: number; recent: NightlyWasteLogRow[]; avgExcess: number } | null = null;
    for (const [dow, items] of buckets.entries()) {
      if (items.length < 2) continue;
      const recent = items.slice(-3);
      const avgExcess =
        recent.reduce((s, x) => s + Math.max(0, x.platesCooked - x.platesServed), 0) /
        recent.length;
      if (!bestCandidate || avgExcess > bestCandidate.avgExcess) {
        bestCandidate = { dow, recent, avgExcess };
      }
    }

    if (bestCandidate && bestCandidate.avgExcess >= 5) {
      const { dow, recent } = bestCandidate;
      const currentAvgCooked = Math.round(
        recent.reduce((s, x) => s + x.platesCooked, 0) / recent.length,
      );
      const avgServed = Math.round(
        recent.reduce((s, x) => s + x.platesServed, 0) / recent.length,
      );
      const buffered = Math.round((avgServed * 1.05) / 5) * 5;
      const suggestedCooked = Math.min(currentAvgCooked, Math.max(avgServed, buffered));
      const platesSaved = Math.max(0, currentAvgCooked - suggestedCooked);
      const estimatedSavingsCad = Math.round(platesSaved * costPerPlateCad);
      const dayNamePlural = DAY_PLURALS[dow];

      if (platesSaved > 0) {
        suggestion = {
          dayNamePlural,
          sampleCount: recent.length,
          currentAvgCooked,
          suggestedCooked,
          platesSaved,
          estimatedSavingsCad,
          message: `Based on your last ${recent.length} ${dayNamePlural}, cook about ${suggestedCooked} plates instead of ${currentAvgCooked} — that's ~${platesSaved} plates and about $${estimatedSavingsCad} saved.`,
        };
      }
    }

    // Where leftovers went
    const rescuedByOrgs = logs.reduce((s, l) => s + l.rescuedByOrgs, 0);
    const rescuedByOpenTable = logs.reduce((s, l) => s + l.rescuedByOpenTable, 0);
    const wasted = logs.reduce((s, l) => s + l.wastedPlates, 0);
    const totalLeftover = rescuedByOrgs + rescuedByOpenTable + wasted;

    res.json({
      hasSampleData,
      costPerPlateCad,
      todayPrefillLeftover,
      logs: logs.map(serializeLog),
      dayOfWeek,
      plainEnglishSummary,
      suggestion,
      destinations: {
        rescuedByOrgs,
        rescuedByOpenTable,
        wasted,
        totalLeftover,
      },
    });
  } catch (err) {
    req.log.error({ err }, "Error computing waste insights");
    res.status(500).json({ error: "Failed to load waste insights." });
  }
});

router.post("/insights/logs", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }
  if (user.role !== "host" && user.role !== "both") {
    res.status(403).json({ error: "Only host accounts can log nightly events." });
    return;
  }

  const parsed = CreateNightlyWasteLogBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? "Please check your numbers.",
    });
    return;
  }

  const { eventDate, eventType, platesCooked, platesServed, platesLeftover, notes } =
    parsed.data;

  try {
    // Auto-calculate where leftovers went from this host's Fadl posts on that date
    const dayStart = new Date(`${eventDate}T00:00:00.000Z`);
    const dayEnd = new Date(dayStart.getTime() + 36 * 60 * 60 * 1000);
    const dayPosts = await db
      .select()
      .from(foodPostsTable)
      .where(
        and(
          eq(foodPostsTable.hostId, user.id),
          eq(foodPostsTable.isSample, false),
          gte(foodPostsTable.createdAt, new Date(dayStart.getTime() - 12 * 60 * 60 * 1000)),
        ),
      );

    const matchingPosts = dayPosts.filter(
      (p) => p.createdAt.getTime() <= dayEnd.getTime(),
    );

    let orgRescued = 0;
    let openTableRescued = 0;
    if (matchingPosts.length > 0) {
      const postIds = matchingPosts.map((p) => p.id);
      const claims = await db
        .select()
        .from(foodClaimsTable)
        .where(
          and(
            inArray(foodClaimsTable.postId, postIds),
            inArray(foodClaimsTable.status, ["claimed", "picked_up"]),
          ),
        );
      orgRescued = claims.reduce((s, c) => s + c.platesClaimed, 0);
      openTableRescued = matchingPosts.reduce(
        (s, p) => s + (p.walkInPlatesTaken ?? 0),
        0,
      );
    }

    const rescuedByOrgs = Math.min(platesLeftover, orgRescued);
    const rescuedByOpenTable = Math.min(
      Math.max(0, platesLeftover - rescuedByOrgs),
      openTableRescued,
    );
    const wastedPlates = Math.max(
      0,
      platesLeftover - rescuedByOrgs - rescuedByOpenTable,
    );

    const existing = await db
      .select()
      .from(nightlyWasteLogsTable)
      .where(
        and(
          eq(nightlyWasteLogsTable.hostId, user.id),
          eq(nightlyWasteLogsTable.eventDate, eventDate),
        ),
      )
      .limit(1);

    let saved: NightlyWasteLogRow;
    if (existing[0]) {
      const [updated] = await db
        .update(nightlyWasteLogsTable)
        .set({
          eventType,
          platesCooked,
          platesServed,
          platesLeftover,
          rescuedByOrgs,
          rescuedByOpenTable,
          wastedPlates,
          isSample: false,
          notes: notes?.trim() || null,
        })
        .where(eq(nightlyWasteLogsTable.id, existing[0].id))
        .returning();
      saved = updated;
    } else {
      const [created] = await db
        .insert(nightlyWasteLogsTable)
        .values({
          hostId: user.id,
          eventDate,
          eventType,
          platesCooked,
          platesServed,
          platesLeftover,
          rescuedByOrgs,
          rescuedByOpenTable,
          wastedPlates,
          isSample: false,
          notes: notes?.trim() || null,
        })
        .returning();
      saved = created;
    }

    res.status(201).json(serializeLog(saved));
  } catch (err) {
    req.log.error({ err }, "Error saving nightly waste log");
    res.status(500).json({ error: "Failed to save nightly log." });
  }
});

router.patch("/insights/cost-per-plate", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  const parsed = UpdateCostPerPlateBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter a cost between $0.50 and $200 CAD." });
    return;
  }

  try {
    await db
      .update(usersTable)
      .set({ costPerPlateCad: parsed.data.costPerPlateCad })
      .where(eq(usersTable.id, user.id));

    res.json({ costPerPlateCad: parsed.data.costPerPlateCad });
  } catch (err) {
    req.log.error({ err }, "Error updating cost per plate");
    res.status(500).json({ error: "Failed to save cost per plate." });
  }
});

export default router;
