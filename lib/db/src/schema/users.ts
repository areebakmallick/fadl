import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  doublePrecision,
  timestamp,
} from "drizzle-orm/pg-core";

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull(), // "host" | "receiver" | "both"
  organizationName: text("organization_name").notNull(),
  hostType: text("host_type"), // "masjid" | "msa" | "community_org" | "event_venue" | "other"
  receiverType: text("receiver_type"), // "shelter" | "student_association" | "food_bank" | "community_group"
  address: text("address").notNull(),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  contactName: text("contact_name").notNull(),
  contactPhone: text("contact_phone").notNull(),
  maxTravelDistanceKm: doublePrecision("max_travel_distance_km"),
  verified: boolean("verified").notNull().default(false),
  savedPickupNotes: text("saved_pickup_notes"),
  costPerPlateCad: doublePrecision("cost_per_plate_cad").notNull().default(8),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const sessionsTable = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const geocodeCacheTable = pgTable("geocode_cache", {
  id: serial("id").primaryKey(),
  normalizedQuery: text("normalized_query").notNull().unique(),
  displayName: text("display_name").notNull(),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type UserRow = typeof usersTable.$inferSelect;
export type InsertUserRow = typeof usersTable.$inferInsert;
export type SessionRow = typeof sessionsTable.$inferSelect;
export type GeocodeCacheRow = typeof geocodeCacheTable.$inferSelect;
