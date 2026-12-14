import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  doublePrecision,
  timestamp,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
import { foodPostsTable } from "./posts";

export const standingClaimsTable = pgTable("standing_claims", {
  id: serial("id").primaryKey(),
  receiverId: integer("receiver_id")
    .notNull()
    .unique()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  minPlates: integer("min_plates").notNull().default(1),
  maxPlates: integer("max_plates").notNull().default(30),
  pickupWithinMinutes: integer("pickup_within_minutes").notNull().default(30),
  maxDistanceKm: doublePrecision("max_distance_km").notNull().default(5),
  excludeAllergens: text("exclude_allergens")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  eventTypes: text("event_types")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  halalOnly: boolean("halal_only").notNull().default(false),
  vegetarianOnly: boolean("vegetarian_only").notNull().default(false),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const foodOffersTable = pgTable("food_offers", {
  id: serial("id").primaryKey(),
  postId: integer("post_id")
    .notNull()
    .references(() => foodPostsTable.id, { onDelete: "cascade" }),
  receiverId: integer("receiver_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  offeredPlates: integer("offered_plates").notNull().default(10),
  distanceKm: doublePrecision("distance_km"),
  status: text("status").notNull().default("pending"), // "pending" | "accepted" | "declined" | "expired"
  exclusiveUntil: timestamp("exclusive_until", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const foodClaimsTable = pgTable("food_claims", {
  id: serial("id").primaryKey(),
  postId: integer("post_id")
    .notNull()
    .references(() => foodPostsTable.id, { onDelete: "cascade" }),
  receiverId: integer("receiver_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  platesClaimed: integer("plates_claimed").notNull(),
  pickupCode: text("pickup_code").notNull(), // 4-digit pickup code
  status: text("status").notNull().default("claimed"), // "claimed" | "picked_up" | "released" | "cancelled"
  claimedAt: timestamp("claimed_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  pickedUpAt: timestamp("picked_up_at", { withTimezone: true }),
  rating: text("rating"), // "good" | "issue"
  ratingNote: text("rating_note"),
  ratedAt: timestamp("rated_at", { withTimezone: true }),
});

export const nightlyWasteLogsTable = pgTable("nightly_waste_logs", {
  id: serial("id").primaryKey(),
  hostId: integer("host_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  eventDate: text("event_date").notNull(), // YYYY-MM-DD
  eventType: text("event_type").notNull().default("iftar"),
  platesCooked: integer("plates_cooked").notNull(),
  platesServed: integer("plates_served").notNull(),
  platesLeftover: integer("plates_leftover").notNull(),
  rescuedByOrgs: integer("rescued_by_orgs").notNull().default(0),
  rescuedByOpenTable: integer("rescued_by_open_table").notNull().default(0),
  wastedPlates: integer("wasted_plates").notNull().default(0),
  isSample: boolean("is_sample").notNull().default(false),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type StandingClaimRow = typeof standingClaimsTable.$inferSelect;
export type FoodOfferRow = typeof foodOffersTable.$inferSelect;
export type FoodClaimRow = typeof foodClaimsTable.$inferSelect;
export type NightlyWasteLogRow = typeof nightlyWasteLogsTable.$inferSelect;
