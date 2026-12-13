import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
import { foodPostsTable } from "./posts";

/**
 * Extension tables designed so later phases (standing claims, 10-minute auto-offer
 * waterfall, one-tap claims with 4-digit pickup codes, and nightly waste logs)
 * plug directly into the existing users and food_posts tables without breaking changes.
 */

export const standingClaimsTable = pgTable("standing_claims", {
  id: serial("id").primaryKey(),
  receiverId: integer("receiver_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  minPlates: integer("min_plates").notNull().default(10),
  maxPlates: integer("max_plates"),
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
});

export const foodOffersTable = pgTable("food_offers", {
  id: serial("id").primaryKey(),
  postId: integer("post_id")
    .notNull()
    .references(() => foodPostsTable.id, { onDelete: "cascade" }),
  receiverId: integer("receiver_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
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
  status: text("status").notNull().default("claimed"), // "claimed" | "picked_up" | "cancelled"
  claimedAt: timestamp("claimed_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  pickedUpAt: timestamp("picked_up_at", { withTimezone: true }),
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
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
