import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import {
  RegisterAccountBody,
  LoginAccountBody,
  DemoLoginBody,
  UpdateProfileBody,
} from "@workspace/api-zod";
import {
  hashPassword,
  verifyPassword,
  createSession,
  clearSession,
  getSessionUser,
  serializeUser,
} from "../lib/auth";
import { DEMO_ACCOUNTS } from "../lib/seed";
import { geocodeWithCache } from "../lib/geo";

const router: IRouter = Router();

router.get("/auth/me", async (req, res) => {
  try {
    const user = await getSessionUser(req);
    res.json({ user: user ? serializeUser(user) : null });
  } catch (err) {
    req.log.error({ err }, "Error fetching current user");
    res.status(500).json({ error: "Failed to load session" });
  }
});

router.post("/auth/register", async (req, res) => {
  const parsed = RegisterAccountBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }

  const data = parsed.data;
  const email = data.email.trim().toLowerCase();

  try {
    const existing = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.email, email))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }

    let latitude = data.latitude ?? null;
    let longitude = data.longitude ?? null;

    if (latitude === null || longitude === null) {
      const geo = await geocodeWithCache(data.address);
      if (geo) {
        latitude = geo.latitude;
        longitude = geo.longitude;
      }
    }

    const passwordHash = hashPassword(data.password);

    const [created] = await db
      .insert(usersTable)
      .values({
        email,
        passwordHash,
        role: data.role,
        organizationName: data.organizationName.trim(),
        hostType:
          data.role === "host" || data.role === "both"
            ? data.hostType ?? "masjid"
            : null,
        receiverType:
          data.role === "receiver" || data.role === "both"
            ? data.receiverType ?? "community_group"
            : null,
        address: data.address.trim(),
        latitude,
        longitude,
        contactName: data.contactName.trim(),
        contactPhone: data.contactPhone.trim(),
        maxTravelDistanceKm:
          data.role === "receiver" || data.role === "both"
            ? data.maxTravelDistanceKm ?? 10
            : null,
        verified: false,
      })
      .returning();

    await createSession(created.id, res);
    res.status(201).json(serializeUser(created));
  } catch (err) {
    req.log.error({ err }, "Error registering account");
    res.status(500).json({ error: "Failed to create account" });
  }
});

router.post("/auth/login", async (req, res) => {
  const parsed = LoginAccountBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter a valid email and password." });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();

  try {
    const rows = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, email))
      .limit(1);

    const user = rows[0];
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    await createSession(user.id, res);
    res.json(serializeUser(user));
  } catch (err) {
    req.log.error({ err }, "Error logging in");
    res.status(500).json({ error: "Login failed" });
  }
});

router.post("/auth/demo-login", async (req, res) => {
  const parsed = DemoLoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid demo role." });
    return;
  }

  const demoConfig = DEMO_ACCOUNTS[parsed.data.demoRole];
  if (!demoConfig) {
    res.status(400).json({ error: "Unknown demo account." });
    return;
  }

  try {
    const rows = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, demoConfig.email))
      .limit(1);

    const user = rows[0];
    if (!user) {
      res.status(404).json({ error: "Demo account not seeded yet." });
      return;
    }

    await createSession(user.id, res);
    res.json(serializeUser(user));
  } catch (err) {
    req.log.error({ err }, "Error logging into demo account");
    res.status(500).json({ error: "Demo login failed" });
  }
});

router.post("/auth/logout", async (req, res) => {
  try {
    await clearSession(req, res);
    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Error logging out");
    res.status(500).json({ error: "Logout failed" });
  }
});

router.patch("/profile", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  const parsed = UpdateProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid profile data" });
    return;
  }

  const updates = parsed.data;
  try {
    let latitude = updates.latitude !== undefined ? updates.latitude : user.latitude;
    let longitude = updates.longitude !== undefined ? updates.longitude : user.longitude;

    if (
      updates.address &&
      updates.address.trim() !== user.address &&
      updates.latitude === undefined &&
      updates.longitude === undefined
    ) {
      const geo = await geocodeWithCache(updates.address);
      if (geo) {
        latitude = geo.latitude;
        longitude = geo.longitude;
      }
    }

    const [updated] = await db
      .update(usersTable)
      .set({
        organizationName:
          updates.organizationName !== undefined
            ? updates.organizationName.trim()
            : user.organizationName,
        hostType: updates.hostType !== undefined ? updates.hostType : user.hostType,
        receiverType:
          updates.receiverType !== undefined ? updates.receiverType : user.receiverType,
        address:
          updates.address !== undefined ? updates.address.trim() : user.address,
        latitude,
        longitude,
        contactName:
          updates.contactName !== undefined
            ? updates.contactName.trim()
            : user.contactName,
        contactPhone:
          updates.contactPhone !== undefined
            ? updates.contactPhone.trim()
            : user.contactPhone,
        maxTravelDistanceKm:
          updates.maxTravelDistanceKm !== undefined
            ? updates.maxTravelDistanceKm
            : user.maxTravelDistanceKm,
        savedPickupNotes:
          updates.savedPickupNotes !== undefined
            ? updates.savedPickupNotes
            : user.savedPickupNotes,
      })
      .where(eq(usersTable.id, user.id))
      .returning();

    res.json(serializeUser(updated));
  } catch (err) {
    req.log.error({ err }, "Error updating profile");
    res.status(500).json({ error: "Failed to update profile" });
  }
});

export default router;
