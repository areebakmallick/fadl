import { eq, and, ilike, inArray } from "drizzle-orm";
import {
  db,
  usersTable,
  foodPostsTable,
  foodClaimsTable,
  foodOffersTable,
  geocodeCacheTable,
  standingClaimsTable,
  nightlyWasteLogsTable,
} from "@workspace/db";
import { hashPassword } from "./auth";
import { logger } from "./logger";

export const DEMO_ACCOUNTS = {
  masjid: {
    email: "host@demo.com",
    role: "host" as const,
    organizationName: "Campbellton Islamic Centre",
    hostType: "masjid",
    receiverType: null,
    address: "1425 Danforth Ave, Toronto, ON M4J 1N2",
    latitude: 43.6826,
    longitude: -79.327,
    contactName: "Areeba Mallick",
    contactPhone: "(416) 555-0142",
    maxTravelDistanceKm: null,
    verified: false,
    savedPickupNotes:
      "Side entrance off Monarch Park Ave — ring bell and ask for Sr. Areeba Mallick.",
  },
  shelter: {
    email: "shelter@demo.com",
    role: "receiver" as const,
    organizationName: "Beaverbrook Shelter",
    hostType: null,
    receiverType: "shelter",
    address: "450 Pape Ave, Toronto, ON M4K 3P9",
    latitude: 43.6768,
    longitude: -79.3508,
    contactName: "Sarah Lin",
    contactPhone: "(416) 555-0198",
    maxTravelDistanceKm: 6,
    verified: true,
    savedPickupNotes: null,
  },
  student_group: {
    email: "students@demo.com",
    role: "both" as const,
    organizationName: "Campus MSA",
    hostType: "msa",
    receiverType: "student_association",
    address: "247 Gerrard St E, Toronto, ON M5A 2G1",
    latitude: 43.6625,
    longitude: -79.3695,
    contactName: "Bilal Hassan",
    contactPhone: "(416) 555-0174",
    maxTravelDistanceKm: 10,
    verified: true,
    savedPickupNotes:
      "Student Centre north door — call Bilal when pulling up.",
  },
};

function nightsAgo(days: number, hourOffset = 0): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(d.getUTCHours() + hourOffset);
  return d;
}

export async function seedDemoData(): Promise<void> {
  try {
    const passwordHash = hashPassword("demo1234");
    const accountIds: Record<string, number> = {};

    for (const [key, acct] of Object.entries(DEMO_ACCOUNTS)) {
      const existing = await db
        .select()
        .from(usersTable)
        .where(eq(usersTable.email, acct.email))
        .limit(1);

      if (existing[0]) {
        accountIds[key] = existing[0].id;
        // One-time idempotent cleanup if an older DB still has "Br. Ahmed" or "Bilal Ahmed"
        if (
          (key === "masjid" || key === "student_group") &&
          (existing[0].savedPickupNotes?.toLowerCase().includes("ahmed") ||
            existing[0].contactName.toLowerCase().includes("ahmed"))
        ) {
          await db
            .update(usersTable)
            .set({
              contactName: acct.contactName,
              savedPickupNotes: acct.savedPickupNotes,
            })
            .where(eq(usersTable.id, existing[0].id));
        }
      } else {
        const [inserted] = await db
          .insert(usersTable)
          .values({
            email: acct.email,
            passwordHash,
            role: acct.role,
            organizationName: acct.organizationName,
            hostType: acct.hostType,
            receiverType: acct.receiverType,
            address: acct.address,
            latitude: acct.latitude,
            longitude: acct.longitude,
            contactName: acct.contactName,
            contactPhone: acct.contactPhone,
            maxTravelDistanceKm: acct.maxTravelDistanceKm,
            verified: acct.verified,
            savedPickupNotes: acct.savedPickupNotes,
          })
          .returning({ id: usersTable.id });

        accountIds[key] = inserted.id;
        logger.info({ email: acct.email }, "Seeded demo account");
      }

      // Also cache demo addresses in geocode_cache
      const normalized = acct.address.trim().toLowerCase().replace(/\s+/g, " ");
      await db
        .insert(geocodeCacheTable)
        .values({
          normalizedQuery: normalized,
          displayName: acct.address,
          latitude: acct.latitude,
          longitude: acct.longitude,
        })
        .onConflictDoNothing();
    }

    // Seed 5 sample past iftar posts for Campbellton Islamic Centre
    const masjidId = accountIds["masjid"];
    if (masjidId) {
      await db
        .update(foodPostsTable)
        .set({
          pickupNotes: DEMO_ACCOUNTS.masjid.savedPickupNotes,
        })
        .where(
          and(
            eq(foodPostsTable.hostId, masjidId),
            ilike(foodPostsTable.pickupNotes, "%ahmed%"),
          ),
        );

      const existingMasjidSamples = await db
        .select({ id: foodPostsTable.id })
        .from(foodPostsTable)
        .where(
          and(
            eq(foodPostsTable.hostId, masjidId),
            eq(foodPostsTable.isSample, true),
          ),
        )
        .limit(1);

      if (existingMasjidSamples.length === 0) {
        await db.insert(foodPostsTable).values([
          {
            hostId: masjidId,
            dishName: "Chicken Biryani",
            eventType: "iftar",
            quantity: 3,
            unit: "trays",
            platesPerTray: 15,
            totalPlates: 45,
            platesRemaining: 0,
            cookedAt: nightsAgo(1, -3),
            pickupDeadline: nightsAgo(1, 0),
            storageMethod: "kept_hot",
            allergens: ["dairy", "nuts"],
            isHalal: true,
            isVegetarian: false,
            pickupNotes:
              "Side entrance off Monarch Park Ave — ring bell and ask for Sr. Areeba Mallick.",
            status: "picked_up",
            isSample: true,
            createdAt: nightsAgo(1, -1),
          },
          {
            hostId: masjidId,
            dishName: "Lamb Mandi & Salata",
            eventType: "iftar",
            quantity: 30,
            unit: "plates",
            platesPerTray: null,
            totalPlates: 30,
            platesRemaining: 0,
            cookedAt: nightsAgo(2, -3),
            pickupDeadline: nightsAgo(2, 0),
            storageMethod: "kept_hot",
            allergens: ["nuts"],
            isHalal: true,
            isVegetarian: false,
            pickupNotes:
              "Side entrance off Monarch Park Ave — ring bell and ask for Sr. Areeba Mallick.",
            status: "picked_up",
            isSample: true,
            createdAt: nightsAgo(2, -1),
          },
          {
            hostId: masjidId,
            dishName: "Red Lentil Shorba & Warm Pita",
            eventType: "iftar",
            quantity: 2,
            unit: "trays",
            platesPerTray: 12,
            totalPlates: 24,
            platesRemaining: 0,
            cookedAt: nightsAgo(3, -3),
            pickupDeadline: nightsAgo(3, 0),
            storageMethod: "kept_hot",
            allergens: ["gluten", "sesame"],
            isHalal: true,
            isVegetarian: true,
            pickupNotes:
              "Side entrance off Monarch Park Ave — ring bell and ask for Sr. Areeba Mallick.",
            status: "picked_up",
            isSample: true,
            createdAt: nightsAgo(3, -1),
          },
          {
            hostId: masjidId,
            dishName: "Beef Nihari & Garlic Naan",
            eventType: "iftar",
            quantity: 25,
            unit: "plates",
            platesPerTray: null,
            totalPlates: 25,
            platesRemaining: 25,
            cookedAt: nightsAgo(4, -3),
            pickupDeadline: nightsAgo(4, 0),
            storageMethod: "kept_hot",
            allergens: ["gluten", "dairy"],
            isHalal: true,
            isVegetarian: false,
            pickupNotes:
              "Side entrance off Monarch Park Ave — ring bell and ask for Sr. Areeba Mallick.",
            status: "expired",
            isSample: true,
            createdAt: nightsAgo(4, -1),
          },
          {
            hostId: masjidId,
            dishName: "Chana Masala & Basmati Rice",
            eventType: "iftar",
            quantity: 2,
            unit: "trays",
            platesPerTray: 15,
            totalPlates: 30,
            platesRemaining: 0,
            cookedAt: nightsAgo(5, -3),
            pickupDeadline: nightsAgo(5, 0),
            storageMethod: "kept_hot",
            allergens: [],
            isHalal: true,
            isVegetarian: true,
            pickupNotes:
              "Side entrance off Monarch Park Ave — ring bell and ask for Sr. Areeba Mallick.",
            status: "picked_up",
            isSample: true,
            createdAt: nightsAgo(5, -1),
          },
        ]);
        logger.info("Seeded 5 sample past posts for Campbellton Islamic Centre");
      }

      // Seed 3 weeks (21 nights) of realistic nightly waste logs for Campbellton Islamic Centre
      const existingLogs = await db
        .select({ id: nightlyWasteLogsTable.id })
        .from(nightlyWasteLogsTable)
        .where(eq(nightlyWasteLogsTable.hostId, masjidId))
        .limit(1);

      if (existingLogs.length === 0) {
        const logRows: Array<{
          hostId: number;
          eventDate: string;
          eventType: string;
          platesCooked: number;
          platesServed: number;
          platesLeftover: number;
          rescuedByOrgs: number;
          rescuedByOpenTable: number;
          wastedPlates: number;
          isSample: boolean;
          notes: string | null;
        }> = [];

        const pad = (n: number) => String(n).padStart(2, "0");
        const today = new Date();
        for (let daysBack = 21; daysBack >= 1; daysBack--) {
          const d = new Date(today.getTime() - daysBack * 24 * 60 * 60 * 1000);
          const ymd = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
          const dow = d.getUTCDay(); // 0=Sun, 5=Fri, 6=Sat
          const weekIdx = Math.floor((21 - daysBack) / 7); // 0, 1, 2

          let platesCooked: number;
          let platesServed: number;
          let eventType = "iftar";

          if (dow === 5) {
            // Fridays: ~35% over-cooking
            platesCooked = [330, 320, 340][weekIdx] ?? 330;
            platesServed = [242, 236, 252][weekIdx] ?? 242;
          } else if (dow === 6) {
            // Saturdays: ~28% over-cooking
            platesCooked = [295, 285, 300][weekIdx] ?? 290;
            platesServed = [230, 222, 236][weekIdx] ?? 228;
          } else if (dow === 0) {
            // Sundays: ~25% over-cooking
            platesCooked = [275, 265, 280][weekIdx] ?? 275;
            platesServed = [220, 212, 224][weekIdx] ?? 218;
            eventType = weekIdx === 1 ? "community_dinner" : "iftar";
          } else if (dow === 4) {
            // Thursdays: ~18% over-cooking
            platesCooked = [245, 255, 250][weekIdx] ?? 250;
            platesServed = [208, 214, 212][weekIdx] ?? 210;
          } else {
            // Mon–Wed weeknights: ~10% over-cooking
            const baseServed = [165, 172, 168][weekIdx] ?? 168;
            const offset = (dow - 1) * 4;
            platesServed = baseServed + offset;
            platesCooked = Math.round(platesServed * 1.1);
          }

          const platesLeftover = Math.max(0, platesCooked - platesServed);
          const rescuedByOrgs = Math.round(platesLeftover * 0.65);
          const rescuedByOpenTable = Math.round(platesLeftover * 0.23);
          const wastedPlates = Math.max(
            0,
            platesLeftover - rescuedByOrgs - rescuedByOpenTable,
          );

          logRows.push({
            hostId: masjidId,
            eventDate: ymd,
            eventType,
            platesCooked,
            platesServed,
            platesLeftover,
            rescuedByOrgs,
            rescuedByOpenTable,
            wastedPlates,
            isSample: true,
            notes: null,
          });
        }

        await db.insert(nightlyWasteLogsTable).values(logRows);
        logger.info("Seeded 21 nightly waste logs for Campbellton Islamic Centre");
      }
    }

    // Seed 1 sample past community dinner post for Campus MSA
    const msaId = accountIds["student_group"];
    if (msaId) {
      const existingMsaSamples = await db
        .select({ id: foodPostsTable.id })
        .from(foodPostsTable)
        .where(
          and(
            eq(foodPostsTable.hostId, msaId),
            eq(foodPostsTable.isSample, true),
          ),
        )
        .limit(1);

      if (existingMsaSamples.length === 0) {
        await db.insert(foodPostsTable).values([
          {
            hostId: msaId,
            dishName: "Chicken Shawarma Wraps & Hummus Platter",
            eventType: "community_dinner",
            quantity: 28,
            unit: "plates",
            platesPerTray: null,
            totalPlates: 28,
            platesRemaining: 0,
            cookedAt: nightsAgo(2, -3),
            pickupDeadline: nightsAgo(2, 0),
            storageMethod: "room_temperature",
            allergens: ["gluten", "sesame", "dairy"],
            isHalal: true,
            isVegetarian: false,
            pickupNotes:
              "Student Centre north door — call Bilal when pulling up.",
            status: "picked_up",
            isSample: true,
            createdAt: nightsAgo(2, -1),
          },
        ]);
        logger.info("Seeded 1 sample past post for Campus MSA");
      }
    }

    // Seed active standing claims for Beaverbrook Shelter and Campus MSA
    const shelterId = accountIds["shelter"];
    if (shelterId) {
      await db
        .insert(standingClaimsTable)
        .values({
          receiverId: shelterId,
          active: true,
          minPlates: 1,
          maxPlates: 30,
          pickupWithinMinutes: 20,
          maxDistanceKm: 5,
          excludeAllergens: [],
          eventTypes: [],
          halalOnly: false,
          vegetarianOnly: false,
        })
        .onConflictDoNothing({ target: standingClaimsTable.receiverId });
    }

    if (msaId) {
      await db
        .insert(standingClaimsTable)
        .values({
          receiverId: msaId,
          active: true,
          minPlates: 1,
          maxPlates: 20,
          pickupWithinMinutes: 30,
          maxDistanceKm: 8,
          excludeAllergens: [],
          eventTypes: [],
          halalOnly: false,
          vegetarianOnly: false,
        })
        .onConflictDoNothing({ target: standingClaimsTable.receiverId });
    }

    // Seed 4 fictional sample hosts across Toronto (2–8 km from Campbellton Islamic Centre)
    const sampleHostIds: Record<string, number> = {
      "students@demo.com": accountIds["student_group"],
    };

    for (const host of SAMPLE_HOSTS) {
      const existing = await db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.email, host.email))
        .limit(1);

      if (existing[0]) {
        sampleHostIds[host.email] = existing[0].id;
      } else {
        const [inserted] = await db
          .insert(usersTable)
          .values({
            email: host.email,
            passwordHash,
            role: "host",
            organizationName: host.organizationName,
            hostType: host.hostType,
            receiverType: null,
            address: host.address,
            latitude: host.latitude,
            longitude: host.longitude,
            contactName: host.contactName,
            contactPhone: host.contactPhone,
            maxTravelDistanceKm: null,
            verified: false,
            savedPickupNotes: host.savedPickupNotes,
          })
          .returning({ id: usersTable.id });

        sampleHostIds[host.email] = inserted.id;
        logger.info({ org: host.organizationName }, "Seeded fictional sample host");
      }

      const normalized = host.address.trim().toLowerCase().replace(/\s+/g, " ");
      await db
        .insert(geocodeCacheTable)
        .values({
          normalizedQuery: normalized,
          displayName: host.address,
          latitude: host.latitude,
          longitude: host.longitude,
        })
        .onConflictDoNothing();
    }

    // Refresh all live sample posts (Campus MSA open table + 4 fictional host open tables + 2 regular available posts)
    await refreshLiveSampleData(sampleHostIds);
  } catch (err) {
    logger.error({ err }, "Failed seeding demo data");
  }
}

const SAMPLE_HOSTS = [
  {
    email: "northgate@sample.fadl.local",
    organizationName: "Northgate Community Centre",
    hostType: "community_organization",
    address: "318 Eglinton Ave E, Toronto, ON M4P 1L6",
    latitude: 43.7082,
    longitude: -79.3895,
    contactName: "Tariq Mansoor",
    contactPhone: "(416) 555-0211",
    savedPickupNotes:
      "Main hall west doors off Eglinton — ask for Br. Tariq at the serving table.",
  },
  {
    email: "riverside@sample.fadl.local",
    organizationName: "Riverside Musalla",
    hostType: "masjid",
    address: "612 Queen St E, Toronto, ON M4M 1G5",
    latitude: 43.6584,
    longitude: -79.3527,
    contactName: "Nadia Siddiqui",
    contactPhone: "(416) 555-0224",
    savedPickupNotes:
      "Lower-level side entrance off Broadview — ask for Sr. Nadia.",
  },
  {
    email: "lakeshore@sample.fadl.local",
    organizationName: "Lakeshore Islamic Society",
    hostType: "community_organization",
    address: "1840 Queen St E, Toronto, ON M4L 1H1",
    latitude: 43.6685,
    longitude: -79.3075,
    contactName: "Hamza Qureshi",
    contactPhone: "(416) 555-0237",
    savedPickupNotes:
      "Rear courtyard gate off Woodbine — ask for Br. Hamza.",
  },
  {
    email: "eastview@sample.fadl.local",
    organizationName: "Eastview Walima Hall",
    hostType: "event_venue",
    address: "2190 Kingston Rd, Scarborough, ON M1N 1T8",
    latitude: 43.7042,
    longitude: -79.257,
    contactName: "Samira Patel",
    contactPhone: "(416) 555-0249",
    savedPickupNotes:
      "Banquet kitchen loading entrance on the east side — ask for Sr. Samira.",
  },
] as const;

type LiveSamplePostSpec = {
  hostEmail: string;
  dishName: string;
  eventType:
    | "iftar"
    | "eid_event"
    | "community_dinner"
    | "wedding_walima"
    | "conference"
    | "other";
  totalPlates: number;
  storageMethod: "kept_hot" | "refrigerated" | "room_temperature";
  allergens: string[];
  isHalal: boolean;
  isVegetarian: boolean;
  pickupNotes: string;
  isOpenTable: boolean;
  openTableStatus: "plenty" | "running_low" | "almost_gone";
};

const LIVE_SAMPLE_POSTS: LiveSamplePostSpec[] = [
  {
    hostEmail: "students@demo.com",
    dishName: "Vegetable Pasta",
    eventType: "community_dinner",
    totalPlates: 12,
    storageMethod: "kept_hot",
    allergens: ["gluten"],
    isHalal: true,
    isVegetarian: true,
    pickupNotes: "Student Centre north door — call Bilal when pulling up.",
    isOpenTable: true,
    openTableStatus: "plenty",
  },
  {
    hostEmail: "northgate@sample.fadl.local",
    dishName: "Chicken Karahi",
    eventType: "eid_event",
    totalPlates: 25,
    storageMethod: "kept_hot",
    allergens: ["dairy"],
    isHalal: true,
    isVegetarian: false,
    pickupNotes:
      "Main hall west doors off Eglinton — ask for Br. Tariq at the serving table.",
    isOpenTable: true,
    openTableStatus: "plenty",
  },
  {
    hostEmail: "riverside@sample.fadl.local",
    dishName: "Daal and Rice",
    eventType: "iftar",
    totalPlates: 15,
    storageMethod: "kept_hot",
    allergens: [],
    isHalal: true,
    isVegetarian: true,
    pickupNotes:
      "Lower-level side entrance off Broadview — ask for Sr. Nadia.",
    isOpenTable: true,
    openTableStatus: "running_low",
  },
  {
    hostEmail: "lakeshore@sample.fadl.local",
    dishName: "Kebab Wraps",
    eventType: "community_dinner",
    totalPlates: 8,
    storageMethod: "kept_hot",
    allergens: ["gluten", "sesame"],
    isHalal: true,
    isVegetarian: false,
    pickupNotes: "Rear courtyard gate off Woodbine — ask for Br. Hamza.",
    isOpenTable: true,
    openTableStatus: "almost_gone",
  },
  {
    hostEmail: "eastview@sample.fadl.local",
    dishName: "Biryani",
    eventType: "wedding_walima",
    totalPlates: 30,
    storageMethod: "kept_hot",
    allergens: ["dairy", "nuts"],
    isHalal: true,
    isVegetarian: false,
    pickupNotes:
      "Banquet kitchen loading entrance on the east side — ask for Sr. Samira.",
    isOpenTable: true,
    openTableStatus: "plenty",
  },
  // Two regular (not open table) available posts so navy pins appear on the receiver map
  {
    hostEmail: "northgate@sample.fadl.local",
    dishName: "Beef Haleem & Naan",
    eventType: "eid_event",
    totalPlates: 20,
    storageMethod: "kept_hot",
    allergens: ["gluten"],
    isHalal: true,
    isVegetarian: false,
    pickupNotes:
      "Main hall west doors off Eglinton — ask for Br. Tariq at the serving table.",
    isOpenTable: false,
    openTableStatus: "plenty",
  },
  {
    hostEmail: "riverside@sample.fadl.local",
    dishName: "Chana Pulao & Raita",
    eventType: "iftar",
    totalPlates: 18,
    storageMethod: "kept_hot",
    allergens: ["dairy"],
    isHalal: true,
    isVegetarian: true,
    pickupNotes:
      "Lower-level side entrance off Broadview — ask for Sr. Nadia.",
    isOpenTable: false,
    openTableStatus: "plenty",
  },
];

export async function refreshLiveSampleData(
  preloadedHostIds?: Record<string, number>,
): Promise<void> {
  try {
    const now = new Date();
    const cookedAt = new Date(now.getTime() - 60 * 60 * 1000);
    const pickupDeadline = new Date(now.getTime() + 2 * 60 * 60 * 1000);

    const hostEmails = Array.from(
      new Set(LIVE_SAMPLE_POSTS.map((p) => p.hostEmail)),
    );
    const hostIdByEmail: Record<string, number> = { ...(preloadedHostIds ?? {}) };

    const missingEmails = hostEmails.filter((e) => !hostIdByEmail[e]);
    if (missingEmails.length > 0) {
      const users = await db
        .select({ id: usersTable.id, email: usersTable.email })
        .from(usersTable)
        .where(inArray(usersTable.email, missingEmails));
      for (const u of users) {
        hostIdByEmail[u.email] = u.id;
      }
    }

    const refreshedPostIds: number[] = [];

    for (const spec of LIVE_SAMPLE_POSTS) {
      const hostId = hostIdByEmail[spec.hostEmail];
      if (!hostId) continue;

      const existing = await db
        .select({ id: foodPostsTable.id })
        .from(foodPostsTable)
        .where(
          and(
            eq(foodPostsTable.hostId, hostId),
            eq(foodPostsTable.dishName, spec.dishName),
          ),
        )
        .limit(1);

      if (existing[0]) {
        const postId = existing[0].id;
        refreshedPostIds.push(postId);
        await db
          .update(foodPostsTable)
          .set({
            eventType: spec.eventType,
            quantity: spec.totalPlates,
            unit: "plates",
            platesPerTray: null,
            totalPlates: spec.totalPlates,
            platesRemaining: spec.totalPlates,
            cookedAt,
            pickupDeadline,
            storageMethod: spec.storageMethod,
            allergens: spec.allergens,
            isHalal: spec.isHalal,
            isVegetarian: spec.isVegetarian,
            pickupNotes: spec.pickupNotes,
            status: "available",
            openToAllAt: now,
            openTableAt: spec.isOpenTable ? now : null,
            openTableStatus: spec.openTableStatus,
            openTableUpdatedAt: spec.isOpenTable ? now : null,
            openTableCountUpdated: false,
            onMyWayCount: 0,
            walkInPlatesTaken: 0,
            isSample: true,
          })
          .where(eq(foodPostsTable.id, postId));
      } else {
        const [inserted] = await db
          .insert(foodPostsTable)
          .values({
            hostId,
            dishName: spec.dishName,
            eventType: spec.eventType,
            quantity: spec.totalPlates,
            unit: "plates",
            platesPerTray: null,
            totalPlates: spec.totalPlates,
            platesRemaining: spec.totalPlates,
            cookedAt,
            pickupDeadline,
            storageMethod: spec.storageMethod,
            allergens: spec.allergens,
            isHalal: spec.isHalal,
            isVegetarian: spec.isVegetarian,
            pickupNotes: spec.pickupNotes,
            status: "available",
            openToAllAt: now,
            openTableAt: spec.isOpenTable ? now : null,
            openTableStatus: spec.openTableStatus,
            openTableUpdatedAt: spec.isOpenTable ? now : null,
            openTableCountUpdated: false,
            onMyWayCount: 0,
            walkInPlatesTaken: 0,
            isSample: true,
          })
          .returning({ id: foodPostsTable.id });
        refreshedPostIds.push(inserted.id);
      }
    }

    // Clear claims and offers ONLY for these refreshed live sample posts (never touches real user posts)
    if (refreshedPostIds.length > 0) {
      await db
        .delete(foodClaimsTable)
        .where(inArray(foodClaimsTable.postId, refreshedPostIds));
      await db
        .delete(foodOffersTable)
        .where(inArray(foodOffersTable.postId, refreshedPostIds));
    }

    logger.info(
      { count: refreshedPostIds.length },
      "Refreshed live sample posts for judging",
    );
  } catch (err) {
    logger.error({ err }, "Failed refreshing live sample posts");
  }
}

let lastSampleRefreshAt = 0;
let inFlightSampleRefresh: Promise<void> | null = null;
let sampleRefreshTimer: ReturnType<typeof setInterval> | null = null;

export async function ensureFreshSampleData(): Promise<void> {
  const FIFTY_FIVE_MIN_MS = 55 * 60 * 1000;
  if (Date.now() - lastSampleRefreshAt < FIFTY_FIVE_MIN_MS) return;
  if (!inFlightSampleRefresh) {
    inFlightSampleRefresh = refreshLiveSampleData().finally(() => {
      lastSampleRefreshAt = Date.now();
      inFlightSampleRefresh = null;
    });
  }
  await inFlightSampleRefresh;
}

export function startSampleRefreshScheduler(): void {
  lastSampleRefreshAt = Date.now();
  if (sampleRefreshTimer) return;
  const ONE_HOUR_MS = 60 * 60 * 1000;
  sampleRefreshTimer = setInterval(() => {
    void refreshLiveSampleData().then(() => {
      lastSampleRefreshAt = Date.now();
    });
  }, ONE_HOUR_MS);
  sampleRefreshTimer.unref();
}
