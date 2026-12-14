import { eq, and, gt, ilike, isNotNull } from "drizzle-orm";
import {
  db,
  usersTable,
  foodPostsTable,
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
    contactName: "Bilal Ahmed",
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
        // One-time idempotent cleanup if an older DB still has "Br. Ahmed" for Campbellton Islamic Centre
        if (
          key === "masjid" &&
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

      // Seed one currently open table from Campus MSA so /open-tables isn't empty in a demo
      const now = new Date();
      const existingOpenTable = await db
        .select({ id: foodPostsTable.id })
        .from(foodPostsTable)
        .where(
          and(
            eq(foodPostsTable.hostId, msaId),
            eq(foodPostsTable.dishName, "Vegetable Pasta"),
            isNotNull(foodPostsTable.openTableAt),
            gt(foodPostsTable.pickupDeadline, now),
          ),
        )
        .limit(1);

      if (existingOpenTable.length === 0) {
        await db.insert(foodPostsTable).values({
          hostId: msaId,
          dishName: "Vegetable Pasta",
          eventType: "community_dinner",
          quantity: 12,
          unit: "plates",
          platesPerTray: null,
          totalPlates: 12,
          platesRemaining: 12,
          cookedAt: new Date(now.getTime() - 60 * 60 * 1000),
          pickupDeadline: new Date(now.getTime() + 2 * 60 * 60 * 1000),
          storageMethod: "kept_hot",
          allergens: ["gluten"],
          isHalal: true,
          isVegetarian: true,
          pickupNotes:
            "Student Centre north loading door — call Yusuf when pulling up.",
          status: "available",
          openToAllAt: now,
          openTableAt: now,
          openTableStatus: "plenty",
          openTableUpdatedAt: now,
          openTableCountUpdated: false,
          onMyWayCount: 0,
          walkInPlatesTaken: 0,
          isSample: false,
        });
        logger.info("Seeded live open table for Campus MSA (Vegetable Pasta)");
      }
    }
  } catch (err) {
    logger.error({ err }, "Failed seeding demo data");
  }
}
