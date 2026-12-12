# Floresta

Website, online ordering and admin portal for **Floresta**, a forest-themed cafe & restaurant in Kolkata. This is an independent full-stack project. Its only shared dependency with other cafes on the platform is the shared Supabase database, kept in the separate `Cafe_Platform_Database` project (see `docs/ADR-001-multi-tenant-data-architecture.md`).

This repository holds Floresta's **two apps**, deployed separately:

| App | Folder | Address | What it is |
|---|---|---|---|
| Public site | `apps/web` | `floresta.in` | Storefront, menu, ordering, bookings. Cache Components; no Supabase code in the browser. |
| Admin portal | `apps/admin` | `admin.floresta.in` | Staff portal. Every Supabase call runs on its server; the browser never holds a sign-in token. |
| Shared code | `packages/shared` | – | Floresta-only code both apps use (site config, design tokens, formatting, hours, bot check, database connection). |

## Stack
Next.js 16 (App Router, Turbopack) · React 19 · Tailwind CSS v4 · Lucide icons · TypeScript · zod · Supabase (Postgres, Auth, Realtime, Storage) · postgres.js · npm workspaces.

## Run it
```bash
npm install
npm run dev:web     # public site   http://localhost:3000
npm run dev:admin   # admin portal  http://localhost:3002
npm run build       # production builds of both apps
npm run lint
npm run typecheck
npm test            # unit tests (Vitest) of all three packages, incl. the portal's security checks
npm run check       # typecheck + lint + tests (what CI runs before the builds)
npm run check:db    # verifies the database connection (verified TLS), tenant role and isolation
node scripts/check-bundles.mjs   # after a build: no browser bundle contains Supabase Auth / database code
```
Each app reads its own `.env.local` (`apps/web/.env.example`, `apps/admin/.env.example`). For local development set `STOREFRONT_URL=http://localhost:3000` and `NEXT_PUBLIC_SITE_URL=http://localhost:3000` in the portal, and `NEXT_PUBLIC_ADMIN_URL=http://localhost:3002` in the public site.
Without `.env.local` the public site still runs: the menu comes from `apps/web/src/data/menu/menu.normalized.json`, hours from `packages/shared/src/config/site.ts`, and orders fall back to WhatsApp.

## Backend setup (one time)

The SQL lives in `../Cafe_Platform_Database`. The schema is applied with the Supabase CLI (`supabase db push` applies every file in `supabase/migrations/`, in order, and records what was applied); its CI workflow tests every change first. Full details, including the dashboard settings: `Cafe_Platform_Database/README.md`. Then run the Floresta provisioning files in the Supabase **SQL editor**:

| # | File | What it does |
|---|---|---|
| 1–4 | `npx supabase db push` (in `Cafe_Platform_Database`), then deploy Edge Function `staff-accounts` | Every migration: tables, row-level security, ordering, staff, GST, offers, security hardening (0019), secret live-alert channel (0020) |
| – | Supabase dashboard | See `Cafe_Platform_Database/README.md` → Dashboard settings (exposed `api` schema, sign-ups off, CAPTCHA, password rules, own SMTP, exact redirect URLs). **Auth → Users → Add user** (the owner). |
| 5 | `provisioning/floresta/01_provision_cafe.sql` | Creates Floresta (replace `OWNER_EMAIL`, confirm hours/address). Note the cafe id it returns. |
| 6 | `provisioning/floresta/02_import_menu.sql` | Uploads the menu from `menu.json` (25 categories, 161 dishes, 84 options) |
| 7 | `provisioning/floresta/03_backend_role.sql` | Creates the `t_floresta` login role (paste a 40-character random password) |
| 7b | `provisioning/floresta/04_clear_gallery_photos.sql` | Unlinks gallery photos from dishes (gallery photos are for the gallery only) |
| 8 | `select * from private.tenant_isolation_audit();` → **0 rows** · `select private.isolation_smoke_test();` → **PASS** | Checks |

Then in this project:
1. Copy `apps/web/.env.example` → `apps/web/.env.local` and `apps/admin/.env.example` → `apps/admin/.env.local`; fill them in (the portal needs `ADMIN_SESSION_SECRET`; both need the same `REVALIDATE_SECRET`).
2. `npm run check:db` → all checks pass.
3. `npm run dev:web` and `npm run dev:admin`, open `http://localhost:3002`, sign in as the owner (two-step verification is optional under **Account Security**).
4. Place a test order on the website: it appears in **Orders** with a chime (turn on Sound Alerts).

### Changing the menu later
- Small edits: admin portal → **Menu Items** / **Categories** (the website refreshes immediately).
- Re-importing the whole printed menu: edit `apps/web/src/data/menu/menu.json`, run `npm run menu:normalize`, then in `Cafe_Platform_Database`: `node scripts/generate-menu-import.mjs ../Website_026_Floresta/apps/web/src/data/menu/menu.normalized.json provisioning/floresta/02_import_menu.sql` and run that SQL. It updates dishes in place, keeps photos and sold-out flags you set in the admin, and hides dishes that are no longer in the file.

## Deploying (two projects from this one repository)
On Vercel (or another host with npm-workspace support), create **two projects** from this repository:

| Project | Root Directory | Domain | Settings |
|---|---|---|---|
| Public site | `apps/web` | `floresta.in` (and `www.`) | everything in `apps/web/.env.example` |
| Admin portal | `apps/admin` | `admin.floresta.in` | everything in `apps/admin/.env.example` |

1. DNS: point the main domain at the public-site project and a `CNAME` record `admin` at the portal project (on Vercel: `cname.vercel-dns.com`).
2. Generate `ADMIN_SESSION_SECRET` (portal only) and `REVALIDATE_SECRET` (the same value on both) with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.
3. Supabase → Authentication → URL Configuration → Redirect URLs: add exactly `https://admin.<your-domain>/admin/reset` and remove any older `/admin/reset` address.
4. Staff open `https://admin.<your-domain>` and sign in. Old `/admin` links on the public site redirect there; old sign-ins the previous portal left on the public site are deleted from visitors' browsers.

Vercel's free Hobby plan is for non-commercial use; a restaurant's site needs the Pro plan (one plan covers both projects) or another host.

## Going live
Every setting is listed in the two `.env.example` files; each server logs anything missing at start-up (`[config] ERROR` / `WARNING`).
The launch checklist (Turnstile keys, order alerts, domain, Supabase auth settings, hosting, smoke test) is in
`docs/PRODUCTION_READINESS_AUDIT.md` → **Manual steps**.

## How the backend works
| Piece | Where | Notes |
|---|---|---|
| Storefront data | `apps/web/src/data/menu/repository.ts`, `apps/web/src/lib/server/storefront.ts` | Read with the `t_floresta` role, cached (`"use cache"`), refreshed after admin edits through the signed `/api/revalidate` (server to server, `REVALIDATE_SECRET`). |
| Checkout | `apps/web/src/app/api/orders/route.ts` → `api.place_order_v2` | The database prices every line, applies the coupon, checks opening hours, minimum order and stock, and numbers the order. The browser's prices are never trusted. Rate-limited per IP and phone; Turnstile. |
| Admin sign-in | `apps/admin/src/app/api/admin/auth/*` | Email + password (and the authenticator code when set up) are sent to the portal's server, which signs in with Supabase and keeps the tokens in an encrypted, HttpOnly, `__Host-` cookie (AES-256-GCM, `ADMIN_SESSION_SECRET`). Password changes, unlocking and removing two-step need the password, checked on the server. |
| Admin data | `apps/admin/src/app/api/admin/*` (all built with `lib/server/adminRoute.ts`) | Same-site check, session, idle lock, role, rate limit and strict input schema on every call; then the query runs with the member's own token, so row-level security applies too. No service-role key anywhere. |
| Live orders | Supabase Realtime, the cafe's secret channel (migration 0020) | IDs only; the browser listens with the public key, then fetches details through the portal's API. Polls every 45 s as a fallback. |
| Photos | Supabase Storage bucket `menu-images`, folder `<cafe_id>/` | Resized in the browser, then checked and re-encoded on the portal's server (drops hidden metadata); only managers and owners can upload. |

Roles: **owners** change prices, the UPI ID, tax and the team; **managers** also edit dishes, categories, offers and timings; **staff** handle orders, mark payments and switch dishes sold out. The owner adds, re-roles and removes people on the portal's **Staff** page (needs the `staff-accounts` Edge Function).

## Read first
| Document | What it governs |
|---|---|
| `docs/DESIGN_SYSTEM.md` | Colours, type, spacing, component recipes. Binding for all UI. Layout mirrors Spicy Garden. |
| `docs/ADR-001-multi-tenant-data-architecture.md` | How Floresta talks to the shared database (tenant role, `api.*` functions, no service-role key). |
| `AGENTS.md` | Next.js 16 notes for coding agents (generated by `next dev`). |

## Layout
```
apps/
  web/                  public site (Next.js)
    src/app/            storefront, legal pages, /api/orders, /api/reservations, /api/whatsapp/optin, /api/revalidate
    src/data/menu/      menu.json (owner's menu), menu.normalized.json, types, repository
  admin/                admin portal (Next.js)
    src/app/admin/      pages: overview, orders, bookings, timing, offers, analytics, menu, categories, contacts, staff, security, login, reset
    src/app/api/admin/  the portal's API (every route through lib/server/adminRoute.ts)
    src/lib/server/     session (encrypted cookie), Supabase server clients, sign-in, rate limits, errors
    src/lib/api.ts      the only way portal pages reach data
packages/shared/src/    site config, design tokens (styles/globals.css), formatting, hours, closure, offers, bot check, db
scripts/                normalize-menu.mjs, check-db.mjs, check-bundles.mjs
```

## Still to confirm with the owner
- Address, phone, WhatsApp, opening hours (`packages/shared/src/config/site.ts` and `01_provision_cafe.sql`).
- Veg / non-veg marks the importer guessed from dish names (egg counts as non-veg), and which photos belong to which dish.
- UPI ID (set it in **Timings & Status**, owner only), minimum order, which order types are offered.
- Reviews show an invitation until real reviews exist. Never add invented reviews or ratings.
