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

export const foodPostsTable = pgTable("food_posts", {
  id: serial("id").primaryKey(),
  hostId: integer("host_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  dishName: text("dish_name").notNull(),
  eventType: text("event_type").notNull().default("iftar"),
  quantity: integer("quantity").notNull(),
  unit: text("unit").notNull().default("plates"), // "plates" | "trays"
  platesPerTray: integer("plates_per_tray"),
  totalPlates: integer("total_plates").notNull(),
  platesRemaining: integer("plates_remaining").notNull(),
  pickupDeadline: timestamp("pickup_deadline", { withTimezone: true }).notNull(),
  cookedAt: timestamp("cooked_at", { withTimezone: true }).notNull(),
  storageMethod: text("storage_method").notNull().default("kept_hot"),
  allergens: text("allergens")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  isHalal: boolean("is_halal").notNull().default(true),
  isVegetarian: boolean("is_vegetarian").notNull().default(false),
  pickupNotes: text("pickup_notes"),
  photoDataUrl: text("photo_data_url"),
  safetyPreparedSafely: boolean("safety_prepared_safely").notNull().default(true),
  safetyAllergensListed: boolean("safety_allergens_listed").notNull().default(true),
  safetyAuthorizedToDonate: boolean("safety_authorized_to_donate").notNull().default(true),
  status: text("status").notNull().default("available"), // "available" | "partly_claimed" | "fully_claimed" | "picked_up" | "expired"
  openToAllAt: timestamp("open_to_all_at", { withTimezone: true }),
  openTableAt: timestamp("open_table_at", { withTimezone: true }),
  openTableStatus: text("open_table_status").notNull().default("plenty"), // "plenty" | "running_low" | "almost_gone" | "all_gone"
  openTableUpdatedAt: timestamp("open_table_updated_at", { withTimezone: true }),
  openTableCountUpdated: boolean("open_table_count_updated").notNull().default(false),
  onMyWayCount: integer("on_my_way_count").notNull().default(0),
  walkInPlatesTaken: integer("walk_in_plates_taken").notNull().default(0),
  isSample: boolean("is_sample").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type FoodPostRow = typeof foodPostsTable.$inferSelect;
export type InsertFoodPostRow = typeof foodPostsTable.$inferInsert;
