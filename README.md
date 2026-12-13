# Fadl — Iftar leftovers, rescued tonight.

**Fadl** (meaning both *"surplus"* and *"bounty/grace"* in Arabic) is a mobile-first community food rescue web app for masjids, MSAs, community organizations, event venues, and nearby shelters.

## Demo Accounts

All seeded demo accounts use the password **`demo1234`** (and can also be accessed in one tap from the landing page):

| Role | Email | Password | Organization | Details |
| :--- | :--- | :--- | :--- | :--- |
| **Host only** (`masjid`) | `host@demo.com` | `demo1234` | Campbellton Islamic Centre | 1425 Danforth Ave, Toronto, ON · 5 seeded sample past iftar posts |
| **Receiver only** (`shelter`) | `shelter@demo.com` | `demo1234` | Beaverbrook Shelter | 450 Pape Ave, Toronto, ON (~2 km away) · Verified ✓ |
| **Both** (`msa` + `student_association`) | `students@demo.com` | `demo1234` | Campus MSA | 350 Victoria St, Toronto, ON (~4 km away) · Verified ✓ · 1 seeded sample past community dinner post |

## Implemented Scope

- **Part A — Accounts & Roles**: Email + password auth with scrypt hashed passwords and Postgres-backed sessions, Host / Receiver / Both signup, top role toggle for dual-role organizations, Nominatim (OpenStreetMap) address geocoding with database caching and map pin confirmation, verified badges, and one-tap demo logins.
- **Part B — Host Posts Leftover Food**: Sub-30-second mobile posting flow with client-side photo compression, dish name, event type, plates/trays with plates-per-tray calculation, quick pickup deadline buttons (30 min / 1 hr / 2 hr), cooked-at time, storage method, allergen tags, Halal/vegetarian toggles, saved pickup notes per host, 3-item required safety checklist, "Post again" from past posts, live countdown timers in local timezone, and a 30-second server-side auto-expiration job.
- **Future-ready schema**: Database tables for standing claims, 10-minute exclusive auto-offer waterfalls, one-tap claims with 4-digit pickup codes, and nightly cooked/served/leftover logs are structured to plug directly into `users` and `food_posts`.
