# Fadl — Iftar leftovers, rescued tonight.

**Fadl** (فضل — meaning both *surplus* and *bounty/grace* in Arabic) is a mobile-first community food rescue PWA built for masjids, MSAs, community organizations, event venues, and nearby shelters, food banks, and neighbors.

**Rescue tonight, prevent tomorrow:** hosts post leftover trays in under 30 seconds, closest matched organizations receive a 10-minute exclusive auto-offer first, each pickup is confirmed independently with a 4-digit code, unclaimed trays can open to the neighborhood via public **Open tables** (no login, no questions asked), and a 15-second nightly log feeds **Waste insights** to help hosts over-cook less next week.

---

## Demo Accounts

One-tap demo buttons are on the landing page, or sign in with password **`demo1234`**:

| Demo Role | Organization | Email | Password | Capabilities |
|---|---|---|---|---|
| **Masjid (Host)** | Campbellton Islamic Centre | `host@demo.com` | `demo1234` | Post food, confirm pickups, open tables, view Waste insights (3 weeks of seeded demo logs) |
| **Shelter (Receiver)** | Beaverbrook Shelter | `shelter@demo.com` | `demo1234` | Standing claim (active, up to 30 plates within 5 km), accept/decline offers, claim plates, rate pickups |
| **Student Group (Both)** | Campus MSA | `students@demo.com` | `demo1234` | Dual-role toggle (Post food / Find food), active standing claim (up to 20 plates), seeded live Open table |

---

## How to Test the Full Flow

1. **Public Open Tables (no login required)**
   - Visit `/open-tables` (or tap **Open tables near you** on the landing page).
   - View Campus MSA's seeded **Vegetable Pasta** table with its green **Plenty** badge, approximate plates, countdown, **Get directions**, and **I'm on my way** button.
   - Tap **I'm on my way** — it locks to one tap per device via local storage and displays *"Thanks — the host knows you're coming ✓"*.
2. **Post Leftovers & Auto-Offer Waterfall (Window 1: Masjid, Window 2: Shelter)**
   - In Window 1, tap **Try as Masjid** → **Post** → publish **40 plates** with a 1-hour deadline.
   - In Window 2 (incognito), tap **Try as Shelter** → see the exclusive **Offered to you** card with its 10-minute timer → accept **30 plates** → note the **4-digit pickup code** in **My pickups**.
   - In Window 2, switch role to **Try as Student Group** → toggle to **Find food** → claim the remaining **10 plates** → note the second **4-digit pickup code**.
3. **Independent Per-Claim Pickup Confirmation & Rating**
   - In Window 1 (**Tonight**), tap **Confirm pickup** on Beaverbrook Shelter's row, enter its 4-digit code, and verify only that claim turns **Picked up ✓** while Campus MSA stays **Claimed** and progress shows **Picked up: 1 of 2 claims (30 of 40 plates)**.
   - In Window 2 (Shelter → **My pickups**), see **Picked up ✓** within 5 seconds and tap **Food was good** or **There was an issue** (issues are visible only to the host).
   - Confirm Campus MSA's 4-digit code to transition the post to **All picked up**.
4. **Volunteer Open Table Controls**
   - Post another dish as Masjid and tap **Open now (demo)** (or use Campus MSA's seeded open table).
   - Tap **Plenty** / **Running low** / **Almost gone** (and optional **–1** / **–5**) and watch `/open-tables` update within 5 seconds.
   - Tap **All gone** to remove it from `/open-tables` immediately and reset the on-my-way counter.
5. **Waste Insights (Part F)**
   - Signed in as Masjid, open the **Insights** tab in the bottom navigation bar.
   - Review the 21-night **Cooked vs. served vs. left over** chart, plain-English day-of-week over-cooking summary, **Next week's suggestion** card (try changing **Cost per plate (CAD)** from `$8` to `$10`), **Where leftovers went**, and the 15-second **Log tonight's event** form.

---

## Tools & Stack Used

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS, Wouter, TanStack Query, Recharts, Lucide Icons, installable PWA manifest
- **Backend**: Node.js 24, Express 5, PostgreSQL, Drizzle ORM, `cookie-parser`, Node `crypto.scrypt` password hashing + Postgres session cookies
- **API Contract & Validation**: OpenAPI 3.1 (`lib/api-spec/openapi.yaml`), Orval codegen, Zod v4
- **Geocoding & Maps**: OpenStreetMap Nominatim (cached in Postgres `geocode_cache`) + Google Maps directions links
- **Workspace**: pnpm monorepo built on Replit

---

*Built for the Ramadan Global Buildathon 2026.*
