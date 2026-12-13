import { and, inArray, lte } from "drizzle-orm";
import { db, foodPostsTable } from "@workspace/db";
import { logger } from "./logger";

export async function expireOverduePosts(): Promise<number> {
  try {
    const now = new Date();
    const expired = await db
      .update(foodPostsTable)
      .set({ status: "expired" })
      .where(
        and(
          inArray(foodPostsTable.status, ["available", "partly_claimed"]),
          lte(foodPostsTable.pickupDeadline, now),
        ),
      )
      .returning({ id: foodPostsTable.id });

    if (expired.length > 0) {
      logger.info({ count: expired.length }, "Auto-expired overdue food posts");
    }
    return expired.length;
  } catch (err) {
    logger.error({ err }, "Error expiring overdue food posts");
    return 0;
  }
}

export function startExpirationScheduler(): NodeJS.Timeout {
  void expireOverduePosts();
  return setInterval(() => {
    void expireOverduePosts();
  }, 30_000);
}
