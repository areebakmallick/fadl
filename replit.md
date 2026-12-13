# Fadl

Mobile-first community food rescue web app ("Iftar leftovers, rescued tonight.") for masjids, MSAs, community organizations, event venues, and nearby shelters.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server
- `pnpm --filter @workspace/fadl run dev` — run the Fadl web app
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + Tailwind CSS + Wouter + TanStack Query (installable PWA)
- API: Express 5 with `cookie-parser` and scrypt + Postgres session auth
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), Orval OpenAPI codegen

## Where things live

- `lib/api-spec/openapi.yaml` — OpenAPI 3.1 contract (source of truth for hooks & Zod schemas)
- `lib/db/src/schema/users.ts` — `users`, `sessions`, and `geocode_cache` tables
- `lib/db/src/schema/posts.ts` — `food_posts` table
- `lib/db/src/schema/future.ts` — extension tables for later phases (`standing_claims`, `food_offers`, `food_claims`, `nightly_waste_logs`)
- `artifacts/api-server/src/routes/` — Express routes (`auth.ts`, `geocode.ts`, `posts.ts`)
- `artifacts/api-server/src/lib/` — auth/session helpers, Nominatim geocoder, 30s expiration scheduler, idempotent demo seed
- `artifacts/fadl/` — mobile-first React PWA (`public/manifest.webmanifest`, `public/icons/`)
- `README.md` — demo account credentials and scope overview

## Architecture decisions

- Custom email + password authentication uses Node `crypto.scrypt` with per-user salts and Postgres-backed `httpOnly` session cookies (`fadl_session`), as requested for Part A and zero-setup demo logins.
- Nominatim geocoding results are normalized and cached in `geocode_cache` in Postgres to stay respectful of OSM rate limits.
- All timestamps are stored as `timestamptz` (UTC) in Postgres and rendered in the browser's local timezone; a 30-second server-side interval (plus a guard on reads) auto-expires overdue posts.
- Photos uploaded with food posts are compressed client-side on an HTML Canvas into JPEG data URLs so posting stays fast on mobile connections.

## Product

- **Part A**: Host, Receiver, and Both accounts; top role toggle for dual-role organizations; Nominatim geocoding with map pin preview; verified receiver badges; landing page with one-tap demo logins.
- **Part B**: Fast leftover food posting form with photo compression, trays-to-plates calculation, 30 min / 1 hr / 2 hr deadline quick buttons, cooked-at time, storage method, allergens, Halal/vegetarian flags, saved pickup notes, 3-item safety checklist, "Post again", live countdowns on the "Tonight" dashboard, and seeded sample history.
