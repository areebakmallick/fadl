import crypto from "crypto";
import type { Request, Response } from "express";
import { eq, and, gt } from "drizzle-orm";
import { db, usersTable, sessionsTable, type UserRow } from "@workspace/db";

const SESSION_COOKIE_NAME = "fadl_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export async function createSession(userId: number, res: Response): Promise<string> {
  const sessionId = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessionsTable).values({
    id: sessionId,
    userId,
    expiresAt,
  });

  res.cookie(SESSION_COOKIE_NAME, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_MS,
  });

  return sessionId;
}

export async function clearSession(req: Request, res: Response): Promise<void> {
  const sessionId = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof sessionId === "string" && sessionId.length > 0) {
    await db.delete(sessionsTable).where(eq(sessionsTable.id, sessionId));
  }
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
}

export async function getSessionUser(req: Request): Promise<UserRow | null> {
  const sessionId = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof sessionId !== "string" || sessionId.length === 0) {
    return null;
  }

  const now = new Date();
  const rows = await db
    .select({ user: usersTable })
    .from(sessionsTable)
    .innerJoin(usersTable, eq(sessionsTable.userId, usersTable.id))
    .where(and(eq(sessionsTable.id, sessionId), gt(sessionsTable.expiresAt, now)))
    .limit(1);

  return rows[0]?.user ?? null;
}

export function serializeUser(row: UserRow) {
  return {
    id: row.id,
    email: row.email,
    role: row.role as "host" | "receiver" | "both",
    organizationName: row.organizationName,
    hostType: row.hostType ?? null,
    receiverType: row.receiverType ?? null,
    address: row.address,
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    contactName: row.contactName,
    contactPhone: row.contactPhone,
    maxTravelDistanceKm: row.maxTravelDistanceKm ?? null,
    verified: row.verified,
    savedPickupNotes: row.savedPickupNotes ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
