import { processWaterfallTimers } from "./waterfall";

export async function expireOverduePosts(): Promise<void> {
  await processWaterfallTimers();
}

export function startExpirationScheduler(): NodeJS.Timeout {
  void processWaterfallTimers();
  return setInterval(() => {
    void processWaterfallTimers();
  }, 30_000);
}
