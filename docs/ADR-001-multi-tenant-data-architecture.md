# ADR-001 — Multi-tenant data architecture for the cafe ordering platform

| | |
|---|---|
| **Status** | Accepted, revision 3 (basis for the Floresta build) |
| **Date** | 2026-12-01 (rev. 2 and 3 same day — see §11) |
| **Shared database** | A **new, dedicated Supabase project** ("platform DB, cell 1"), built from a clean baseline. Floresta is its first tenant. Spicy Garden's existing Supabase project is **not** this database (§9). |
| **Reference project analysed** | `Website_012_Spicy_Garden_03/realdemo-spicy-garden` (Next.js 15 + Supabase) |
| **Project model (fixed requirement)** | Every cafe is a **completely independent full-stack project** (own repo, frontend, backend, admin portal, stack choices, release cadence). The **only** thing cafes share is **one Supabase database**. |
| **Decision in one line** | **Pooled row-level isolation** (one shared schema, `cafe_id` on every tenant row, enforced by Postgres RLS + composite foreign keys), built so any tenant can be **lifted into its own Supabase project unchanged** when it needs to be. Plus **per-tenant database credentials**, **business invariants enforced inside the database** (because no application code is shared), a **standalone database project** that alone owns the schema, and a **tiered customisation model**. |

---

## 0. TL;DR for whoever builds the next site

1. **Do not** create tables per cafe. **Do not** create a schema per cafe. **Do not** start with a database per cafe.
2. Every tenant table has `cafe_id uuid NOT NULL` (no default), a primary key that **starts with `cafe_id`**, composite foreign keys `(cafe_id, …)`, an index that leads with `cafe_id`/`branch_id`, RLS on, and the immutable-tenant-key trigger.
3. A cafe's deployment **never holds the Supabase service-role key**. It connects with **its own Postgres login role** that RLS pins to its own `cafe_id`. Leaking one cafe's secrets must expose only that cafe.
4. Cafe-specific requirements go through the **customisation ladder** (§6): config → feature flag → custom field → optional module table → (rarely) a silo. The shared core schema only ever changes **additively**.
5. Cafe projects are **fully independent** and share no application code. Therefore **every rule that must be identical for all cafes lives in the database**: tenant stamping, pricing and totals, order numbering, status-transition validation, entitlement checks. Cafe projects call database functions for these instead of re-implementing them (§4.6).
6. The schema is owned by a **standalone database project** (not inside any cafe's project). Cafe projects never run DDL; their DB roles can't. Migrations are applied by that project's CI (Supabase CLI), are **expand/contract only**, and must keep every currently deployed cafe project working.

The rest of this document is the reasoning, the risks, and the concrete templates.

---

## 1. Context and requirements

- Subscription SaaS for growing cafes/restaurants: online ordering on each cafe's website plus an admin portal per cafe.
- Each cafe is a **completely separate full-stack project** (its own repository, frontend, backend and admin portal; it may even use a different stack). **All data lives in one Supabase project** with strict tenant isolation. No application code, package or folder is shared between cafe projects; the database is the only shared component.
- Cafes have **different, unforeseen business requirements**. A change made for one cafe must **not** force changes onto the others.
- Must scale from a handful to hundreds/thousands of cafes, each with 1–50 branches, and stay cheap to operate for a small team.

### Forces that matter most (in priority order)
1. **Isolation strength** — a bug or leaked secret in one cafe must not expose another.
2. **Change independence** — one cafe's feature must not ripple into the others.
3. **Operational cost** — migrations, backups, onboarding, monitoring for N tenants with a tiny team.
4. **Scalability** — data volume, connections, realtime fan-out, noisy neighbours.
5. **Platform optionality** — cross-cafe analytics, billing/metering, a future marketplace app, moving big tenants elsewhere.

---

## 2. What the reference project does (assessed on its merits)

The Spicy Garden project already uses row-level isolation. The brief says that should not bias the decision, so it was evaluated as evidence, not as a default.

### 2.1 Its tenancy model
- `cafes` (tenant, billing unit) → `branches` (outlet). `cafe_id` = isolation wall; `branch_id` = outlet scope inside a cafe.
- Tenant identity of a deployment comes **only from env** (`CAFE_ID`), never from the request (`src/lib/supabase/tenant.ts`). Production refuses to start without it.
- 20+ tenant tables, each with `cafe_id NOT NULL`, **no default** (a forgotten id is an error, not a silent write into another cafe), composite FKs `(cafe_id, branch_id) → branches(cafe_id, id)`, and a `zz_prevent_tenant_key_change` trigger that makes tenant keys immutable.
- RLS built from two templates (`cafe_id = ANY(auth_cafe_ids(role))`, `branch_id = ANY(auth_branch_ids(role))`), with owner/manager/staff roles, per-branch staff restriction, and platform admins.
- Tooling: `enable_tenant_rls()` wires a new table into the template, `tenant_isolation_audit()` lints every table for tenancy defects, `provision_cafe()` / `add_branch()` create tenants atomically.
- Extensibility already present: `attributes JSONB` on core entities + `custom_field_definitions`, plan entitlements (`plans.features`) + per-cafe overrides (`cafe_features`), per-branch counters, per-branch menu overrides.
- App layer: `tenantDb()` wrapper auto-filters/stamps `cafe_id`/`branch_id` on every query (`src/lib/supabase/tenantDb.ts`).

### 2.2 What it gets right (keep these)
| Practice | Why it matters |
|---|---|
| Tenant id from trusted env only | Request data can never pick the tenant |
| `cafe_id NOT NULL`, no default | A missed id fails loudly |
| Composite FKs including `cafe_id` | The database itself refuses cross-tenant references (an order item can't point at another cafe's menu item) |
| Immutable tenant keys (trigger) | Rows can't be "moved" into another tenant by an UPDATE |
| `tenant_isolation_audit()` | Isolation is linted, not just hoped for |
| Per-branch counters, UUID ids, no global sequences | Tenants are **portable** (can be copied to another DB without id collisions) |
| JSONB `attributes` + field definitions + feature flags | Per-cafe divergence without schema forks |
| Idempotent, converging migrations | Safe re-runs |

### 2.3 Weaknesses found (fix these in the new design)
| # | Finding | Evidence | Risk |
|---|---|---|---|
| W1 | **Every cafe deployment holds the service-role key**, which bypasses RLS for *all* cafes. Storefront reads/writes go through it (`serverDb.ts`, `auth.ts` prefers `getSupabaseAdminClient()`). | `.env.example` marks `SUPABASE_SERVICE_ROLE_KEY` as REQUIRED | **Critical.** On the storefront path, isolation is enforced only by the app-level `tenantDb` wrapper. One leaked env file, a compromised build pipeline, or a developer working on one cafe's bespoke code gets read/write access to every cafe. RLS is bypassed on the busiest path. |
| W2 | **Business rules that write shared data live only in app code**: pricing, discounts, totals, order validation (`placeOrder.ts`, `orderDiscounts.ts`). Independent projects are intended, so the issue isn't duplication itself. | `src/lib/orders/*` | Each independent cafe project would re-implement these rules, and they will drift. The shared database then holds orders whose totals, discounts or statuses follow different rules per cafe. Platform reporting, billing and any future cross-cafe feature can no longer trust the data. Rules that protect the shared data must be enforced **in the database** (§4.6). |
| W3 | Migrations applied by **pasting into the SQL editor**; applied-state tracked by hand in a README (one migration listed as "not yet applied"). | `supabase/README.md` | Schema drift between environments; no gate that stops a breaking change reaching N live deployments. |
| W4 | **Order + order items are written in two non-atomic calls**; an items failure is only logged. | `placeOrder.ts` lines ~307–359 | Orders with missing lines. supabase-js over PostgREST has no multi-statement transactions. |
| W5 | Realtime uses `postgres_changes` on `orders`. | `admin/orders/page.tsx`, `AudioAlertContext.tsx` | Every change is RLS-checked once per subscriber across *all* tenants. This scales poorly as cafes × open admin tabs grow. |
| W6 | Business enums are DB `CHECK` lists (e.g. order `status IN (...)`). | `initial_schema.sql` | The first cafe that needs `out_for_delivery` or `awaiting_payment` forces a global constraint change, and older deployments may mis-render the new value. This is exactly the "one cafe's change hits everyone" problem. |
| W7 | High-volume tables (`orders`) use PK `(id)` with a separate unique `(cafe_id, id)`. | baseline §8.4 | Tenant-based partitioning later needs `cafe_id` in every unique key, so it would require a PK rewrite on the largest table. |
| W8 | Platform-admin helper returns **an array of every cafe/branch id** in each policy evaluation. | `advisor_cleanup.sql` §1 | Fine at 10 cafes, wasteful at 5,000. Use a boolean short-circuit instead. |
| W9 | Auth is one shared user pool with project-wide email templates and redirect allow-list. | Supabase platform behaviour | Password-reset/invite emails can't be branded per cafe without an Auth **Send Email Hook**; every cafe domain must be in the redirect allow-list. |

None of these are arguments *against* row-level isolation. W1 is an argument about **credentials**. W2, W3, W6 and W7 are about **how change is managed**. They would hurt just as much (or more) under the other models.

---

## 3. Options considered

### Option A — Separate tables per cafe (`orders_floresta`, `orders_spicy_garden`, …)
- **Isolation:** weak. Same schema, same roles. Isolation is just a naming convention, and one wrong string concatenation crosses tenants. RLS can't express it generically.
- **Change independence:** seems high ("I can alter only Floresta's table") but it is a trap. The shared app code must now handle N table shapes, so every divergence becomes a code branch.
- **Ops:** every migration × N tables. N× indexes, N× policies, N× realtime publications. PostgREST's schema cache and Supabase's type generation grow linearly with tenants, and generated TS types become unusable.
- **Platform features:** cross-cafe analytics needs dynamic `UNION ALL` over N tables.
- **Verdict:** ❌ **Rejected outright.** It has the costs of a silo without its isolation benefits. It's an anti-pattern at any scale.

### Option B — Schema per cafe in the shared database (`floresta.orders`, `spicy_garden.orders`)
- **Isolation:** medium. Separate namespaces, and Postgres roles can be granted per schema. But Supabase Auth, Storage, Realtime and the service role are still shared, so the biggest hole (W1) is unchanged.
- **Change independence:** allows per-tenant DDL, which **guarantees divergence**. After a year you maintain N slightly different schemas, and every shared feature needs N variants of its migration.
- **Supabase fit:** poor. The Data API only serves schemas explicitly listed in *API settings → Exposed schemas*, so every new cafe means a config change plus a schema-cache reload. Realtime publications, storage policies and type generation are all per schema. Catalog bloat (tables × tenants) slows `pg_dump`, the advisors and Studio as tenants grow.
- **Ops:** migration runner must loop over schemas; a failure mid-loop leaves tenants on different versions.
- **Verdict:** ❌ **Rejected.** It concentrates the operational cost of silos into one database while keeping the shared-infrastructure risks.

### Option C — Database (Supabase project) per cafe
- **Isolation:** strongest. Separate credentials, auth pools, backups, compute. A leak is contained.
- **Change independence:** truly independent schemas are possible, but that is a **liability, not a feature**, for a product company. N divergent schemas means N products, and every platform feature (new payment method, GST change, WhatsApp template change) becomes N projects of work.
- **Cost:** each Supabase project carries its own compute. At the time of writing, roughly ~US$10/month minimum per extra project on paid plans (**verify current pricing**), before storage/egress. At 300 cafes on a ~₹1–3k/month subscription, that eats much of the margin. Free-tier projects pause and are capped per account, so they are unusable for production.
- **Ops:** migrations fan out to N projects (partial failure = version skew), N sets of Auth settings/SMTP/redirect URLs, N dashboards, N backup policies, N monitoring targets, N secrets rotations. Onboarding a cafe means provisioning a project (minutes, API-driven, but failure-prone).
- **Platform features:** cross-tenant analytics, platform-wide billing metering, a future "order from any cafe" marketplace app, shared customer identity — all need an extra data pipeline.
- **Where it wins:** per-tenant point-in-time restore, data residency, a contractual "dedicated database" requirement, a chain whose load would starve others.
- **Verdict:** ⚠️ **Not the default.** Kept as a **deliberate escape hatch** for specific tenants (see §4.7).

### Option D — Shared schema, row-level isolation (pool)
- **Isolation:** strong *if* enforced in the database (RLS + composite FKs + immutable keys + audit) **and** each deployment's credential is tenant-scoped. The reference project already proves the first half; §4.2 closes the second.
- **Change independence:** achieved by **design discipline**, not physical separation: additive-only core schema, per-tenant behaviour in data (config, flags, custom fields), optional module tables. See §6.
- **Cost:** one project, one compute tier, scaled vertically then by cells. Marginal cost per cafe ≈ rows + storage.
- **Ops:** one migration run, one backup policy, one Auth config, one place to monitor. Onboarding is a single `provision_cafe()` transaction (seconds).
- **Platform features:** cross-cafe analytics, metering, a marketplace, platform admin tooling are all simple SQL.
- **Weak spots (all mitigated in §4/§8):** noisy neighbours, project-level PITR (no one-click single-tenant restore), shared Auth config, a single RLS bug affects everyone (mitigated by the audit + isolation test suite).
- **Verdict:** ✅ **Chosen**, in the hardened form below.

### Scorecard (5 = best)
| Criterion | A: Table/tenant | B: Schema/tenant | C: DB/tenant | **D: Row-level (hardened)** |
|---|:-:|:-:|:-:|:-:|
| Isolation strength | 1 | 3 | 5 | **4** |
| Blast radius of a leaked deployment secret | 1 | 2 | 5 | **4** (with per-tenant DB roles) |
| Handling divergent requirements *without* forking the product | 1 | 2 | 2 | **5** |
| Cost per tenant | 4 | 4 | 1 | **5** |
| Migration / ops effort at 300+ tenants | 1 | 1 | 2 | **5** |
| Onboarding speed | 3 | 3 | 2 | **5** |
| Cross-tenant analytics, billing, marketplace | 1 | 2 | 1 | **5** |
| Noisy-neighbour protection | 2 | 2 | 5 | **3** (+ silo hatch → 5 where needed) |
| Per-tenant restore / residency | 1 | 2 | 5 | **3** (+ silo hatch) |
| Fit with Supabase (Auth, Realtime, Storage, Data API) | 1 | 2 | 4 | **5** |

---

## 4. The decision in detail

> **Pooled row-level isolation, with database-enforced tenancy, tenant-scoped credentials, database-enforced business invariants, a standalone database project as the single owner of an additive-only schema contract, fully independent cafe projects as its clients, and a silo escape hatch for the rare tenant that needs physical separation.**

### 4.1 Tenancy model
```
platform (control plane: plans, cafes registry, billing, placements)
 └── cafe  (tenant: isolation wall, billing unit, brand)         cafe_id
      └── branch (outlet: orders, timings, stock, till, staff)   branch_id
```
- "Control plane" in this document means **the database project's own operator tooling** (provisioning scripts/SQL functions run with the service role, migrations, platform reports). If a platform-admin UI is ever built, it is one more independent project, not part of any cafe's project.
- `cafe_id` is the **only** isolation boundary. `branch_id` is authorisation *inside* a tenant, never a security wall between tenants.
- Tenant identity of a deployment is **configuration**, never request input.
- Branch selection from query/cookie is allowed but always re-validated against the cafe (as the reference does).

### 4.2 Credentials: three access paths, none of them god-mode in a cafe app
This is the most important change from the reference project (W1).

| Path | Who | Credential | Isolation enforced by |
|---|---|---|---|
| **Storefront backend** (menu, checkout, status, OTP) | Each cafe's server code | **Per-tenant Postgres login role** (e.g. `t_floresta`) via the Supavisor pooler | RLS policies `TO cafe_backend` keyed on `session_user` → `cafe_id`, plus grants |
| **Admin portal** | Signed-in owner/manager/staff | Supabase Auth user JWT (anon/publishable key + session) | RLS membership templates (`auth_cafe_ids`/`auth_branch_ids`) |
| **Control plane** (provisioning, billing, migrations, platform admin) | Platform operator only | Service-role key / migration role | Not deployed to any cafe app, ever |

Why a per-tenant **Postgres role** rather than a per-tenant JWT: Supabase JWTs are signed with a project-wide key, so anyone who can mint a token for cafe A can mint one for cafe B. A Postgres login role's password is a credential the database itself checks, and it maps to exactly one tenant.

Side benefits of the direct-SQL path:
- **Real transactions**: order + items + counters + customer upsert commit or roll back together (fixes W4).
- **Per-tenant guard rails**: `statement_timeout`, `CONNECTION LIMIT`, `idle_in_transaction_session_timeout` per role (noisy-neighbour control).
- **Per-tenant observability**: `pg_stat_statements` and logs are attributable by role.

**Fallback (if direct SQL is not wanted):** a single **data gateway** (Supabase Edge Function or small platform API) holds the service role. Each cafe backend calls it with a **per-tenant API key** (stored hashed, rotatable), and the gateway resolves `cafe_id` from the key and stamps it. This is weaker than the role approach (the gateway is a shared choke point) but still far better than service-role keys in N deployments.

> **Spike required before build:** confirm a custom `LOGIN` role connects through Supavisor in **transaction mode** (`<role>.<project_ref>` username, port 6543, prepared statements disabled in the client) and that `session_user` equals the tenant role inside policies.

### 4.3 Table template (every tenant table)
```sql
CREATE TABLE public.reservations (
    cafe_id     uuid        NOT NULL,                 -- no DEFAULT, ever
    id          uuid        NOT NULL DEFAULT gen_random_uuid(), -- prefer UUIDv7 (time-ordered) from the app / uuidv7() on PG18
    branch_id   uuid        NOT NULL,
    guest_name  text        NOT NULL,
    party_size  int         NOT NULL CHECK (party_size BETWEEN 1 AND 100),
    reserved_for timestamptz NOT NULL,
    status      text        NOT NULL DEFAULT 'requested',   -- validated against workflow config, not a CHECK list (see §6.4)
    attributes  jsonb       NOT NULL DEFAULT '{}'::jsonb,   -- per-cafe custom fields
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    deleted_at  timestamptz,                               -- soft delete for business entities
    PRIMARY KEY (cafe_id, id),                             -- tenant-first PK: partition-ready (fixes W7)
    FOREIGN KEY (cafe_id, branch_id) REFERENCES public.branches (cafe_id, id) ON DELETE CASCADE
);
CREATE INDEX ON public.reservations (branch_id, reserved_for);
SELECT private.enable_tenant_rls('public.reservations', scope => 'branch', write_role => 'staff');
-- enable_tenant_rls(): RLS on + member policies (TO authenticated) + backend policies (TO cafe_backend)
--                      + immutable-tenant-key trigger + grants to cafe_backend
```
Rules:
- PK and every UNIQUE constraint **start with `cafe_id`** (or `branch_id` for per-branch counters). Business-unique values (coupon codes, slugs, idempotency keys, phone numbers) are unique **per cafe**, never globally.
- Every FK to another tenant table is **composite with `cafe_id`**, so cross-tenant references are impossible.
- No global sequences. Human-readable numbers (order no., invoice no., KOT no.) come from per-branch counters.
- `tenant_isolation_audit()` returns 0 rows in CI. Extend it to also check: PK leads with `cafe_id`, policies exist for **both** `authenticated` and `cafe_backend`, no table grants to `anon`.

### 4.4 RLS for the backend role (sketch)
```sql
-- Control-plane mapping: DB login role -> cafe (platform-owned, not exposed by the Data API)
CREATE TABLE private.tenant_db_roles (
    role_name name PRIMARY KEY,
    cafe_id   uuid NOT NULL UNIQUE REFERENCES public.cafes(id) ON DELETE CASCADE
);

CREATE FUNCTION private.backend_cafe_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT cafe_id FROM private.tenant_db_roles WHERE role_name = session_user
$$;  -- session_user (the login role), NOT current_user (which is the definer here)

CREATE ROLE cafe_backend NOLOGIN;                         -- group role: holds grants + is the policy target
GRANT USAGE ON SCHEMA public, private TO cafe_backend;
GRANT EXECUTE ON FUNCTION private.backend_cafe_id() TO cafe_backend;

-- per table (generated by enable_tenant_rls). Grants follow §4.6:
-- rule-bearing tables are read-only for cafe roles; writes go through api.* functions.
GRANT SELECT ON public.orders, public.order_items TO cafe_backend;
GRANT SELECT, INSERT, UPDATE ON public.reservations TO cafe_backend;   -- plain module table: direct writes OK
CREATE POLICY "backend: own cafe" ON public.orders FOR ALL TO cafe_backend
    USING      (cafe_id = (SELECT private.backend_cafe_id()))
    WITH CHECK (cafe_id = (SELECT private.backend_cafe_id()));

-- provisioning a tenant (inside provision_cafe, run by the control plane):
CREATE ROLE t_floresta LOGIN PASSWORD '<generated>' IN ROLE cafe_backend CONNECTION LIMIT 20;
ALTER ROLE t_floresta SET statement_timeout = '5s';
ALTER ROLE t_floresta SET idle_in_transaction_session_timeout = '10s';
INSERT INTO private.tenant_db_roles VALUES ('t_floresta', '<cafe uuid>');
```
- Platform tables (`plans`, `cafes` writes, `cafe_features`, billing) get **no** grants to `cafe_backend`. Entitlements are read through a `SECURITY DEFINER` function scoped to `backend_cafe_id()`.
- Platform-admin bypass in member policies should be a boolean short-circuit (`(SELECT private.is_platform_admin()) OR cafe_id = ANY(...)`), not "array of every id" (fixes W8).
- Each cafe project should still keep its own app-level tenant wrapper (like the reference project's `tenantDb`) as **defence in depth**. With the role approach it is a second lock, not the only one, so a cafe project that skips it can harm only itself.

### 4.5 Project topology: independent cafe projects + one database project (fixes W2, W3)
```
Antigravity/
├── Cafe_Platform_Database/        ← standalone project (own git repo). Owns the shared database. No UI.
│   ├── supabase/
│   │   ├── config.toml
│   │   ├── migrations/            the ONLY place DDL for the shared database is written
│   │   ├── seed.sql               two fictional cafes + branches + members, for tests only
│   │   └── tests/                 pgTAP: isolation, invariants, public-contract tests
│   ├── provisioning/              runbooks + SQL: provision_cafe, add_branch, rotate_tenant_password, offboard_cafe
│   └── contract/
│       ├── CONTRACT.md            the public surface cafe projects may use (tables, columns, api functions), its version, deprecations
│       ├── CHANGELOG.md           what changed per contract version and what cafe projects must do (usually nothing)
│       └── database.types.ts      generated per release (`supabase gen types`), for projects to COPY, not import
│
├── Website_012_Spicy_Garden_03/   ← independent cafe project (still on its own legacy Supabase project; may join later, §9)
└── Website_026_Floresta/          ← independent cafe project (this one)
```
- **Cafe projects share no code with each other or with the database project.** Each one has its own repo, frontend, backend, admin portal, dependencies and deploy pipeline, and may use a different stack.
- A cafe project **consumes** the database through the published contract: it copies the generated types of the contract version it targets, reads `CONTRACT.md`, and connects with its own tenant credentials (§4.2). Copying is deliberate, so no cafe project depends on another's release cycle.
- A cafe project **never** contains migrations for the shared database, and its DB role has no `CREATE`/`ALTER` rights. A cafe's new data need is raised as a change request to the database project and placed on the customisation ladder (§6).
- Spicy Garden's own `supabase/migrations/` folder keeps managing **its legacy project only**. It is reference material for the new baseline, never applied to the platform DB (§9).
- Cafe-specific content (names, hours, addresses, images, copy) lives in that cafe's own project or in its rows (`cafe_settings`, `branch_settings`, storage `cafes/<cafe_id>/…`).

### 4.6 The database is the shared product: invariants live in SQL, not in cafe code
With no shared application code, anything written only in app code exists N times and drifts. Classify every rule:

| Kind of rule | Where it lives | Examples |
|---|---|---|
| **Protects the shared data or other tenants** | **Database** (constraints, triggers, `api` functions) | Tenant stamping and isolation; immutable tenant keys; order numbering; prices taken from the menu tables, never from the client; totals = Σ lines − discount + tax; valid status transitions; entitlement checks (feature flags, branch limits); money-column guards; customer-book linking |
| **Shared behaviour that cafes may configure** | Database function that reads **per-cafe config** | Tax rate, rounding, coupon rules, minimum order, workflow statuses, delivery radius |
| **Presentation and cafe-specific UX** | The cafe's own project, freely | Design, pages, checkout flow UI, copy, how the admin portal looks, extra cafe-only screens |
| **Cafe-only integrations** | The cafe's own project (rung 5 of §6) | Its ERP export, its own analytics tool, its own marketing tool |

**The public database API** is an `api` schema of **versioned functions**, the stable surface cafe projects call for every write that carries business rules:
```sql
-- Called by a cafe backend (role t_<cafe>) — the cafe is derived, never passed in.
CREATE FUNCTION api.place_order_v1(
    p_branch_id      uuid,
    p_lines          jsonb,          -- [{item_id, variant, quantity}] — no prices accepted from the client
    p_customer       jsonb,          -- {name, phone}
    p_fulfilment     jsonb,          -- {type: 'delivery'|'takeaway'|'dine-in', address?, coordinates?}
    p_payment_mode   text,
    p_coupon_code    text DEFAULT NULL,
    p_idempotency_key text DEFAULT NULL,
    p_attributes     jsonb DEFAULT '{}'::jsonb   -- validated against the cafe's custom_field_definitions
) RETURNS jsonb                     -- {order_id, order_number, order_ref, totals, replay}
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_cafe uuid := private.backend_cafe_id();   -- NULL for anyone who isn't a tenant role → refuse
BEGIN
    -- 1. refuse if v_cafe is NULL, branch not in v_cafe, branch closed, or online_ordering flag off
    -- 2. idempotency replay on (cafe_id, idempotency_key)
    -- 3. price every line from menu_items + branch_menu_overrides of v_cafe
    -- 4. apply coupon/offer rules + tax from cafe/branch config
    -- 5. INSERT order + order_items + counter + customer link + audit event — ONE transaction
    -- 6. RETURN the result
END $$;
```
- **Two callers, one rule.** The cafe's *backend* calls with its tenant role, and the cafe is derived from `backend_cafe_id()`. The cafe's *admin portal* (staff POS, status changes) calls with the signed-in user's JWT: the function takes `p_cafe_id` and verifies membership and role via `private.has_cafe_role` / `has_branch_role`. A member of two cafes can only act where they are a member. The `api` schema is added once to the Data API's exposed schemas, so it doesn't grow with tenants.
- Similar functions for other rule-bearing writes: `api.update_order_status_v1` (validates the transition against the cafe's workflow config), `api.apply_discount_v1` (manager only), `api.set_item_availability_v1`, `api.record_payment_v1`.
- Plain reads (menu, settings, order lists) may query tables directly. RLS confines them, and the columns are listed in `CONTRACT.md`.
- **Versioning:** a breaking change to a function creates `_v2` next to `_v1`. `_v1` is removed only after no cafe project calls it (tracked with `pg_stat_user_functions` or call logging). This is how one cafe's new need never forces another cafe project to change.
- The function body is the single implementation of the rule. Cafe projects may show prices and totals for UX, but the database decides what is stored.
- This also fixes W4 (non-atomic order writes) for every cafe project at once.

### 4.7 The silo escape hatch (Option C, on demand)
Because tenants are **portable** (UUID ids, no global sequences, every row carries `cafe_id`, no cross-tenant FKs), any cafe can be moved to its own Supabase project running **the exact same migrations**:

1. Provision a new project, run the standard migrations.
2. Copy that tenant's rows (`WHERE cafe_id = $1`, FK order) + storage prefix `cafes/<id>/`.
3. Switch the cafe app's env (DB host/role) → short write-freeze → cutover.
4. Record placement in the control plane: `tenant_placements(cafe_id, project_ref, region, since)`.

Use it when a tenant needs: contractual dedicated DB, data residency, single-tenant PITR, or its load threatens others. The same mechanism provides **horizontal scale ("cells")**: when one project fills up, new tenants go to cell 2 with an identical schema. The schema stays **one product** everywhere. A silo never gets private schema forks, only optional modules (§6).

### 4.8 Realtime (fixes W5)
- Use **Broadcast** with **private channels** (`cafe:<cafe_id>:branch:<branch_id>:orders`) fed from the database (trigger → `realtime.broadcast_changes`/`realtime.send`), authorised by RLS policies on `realtime.messages` keyed on membership.
- Payloads carry ids + minimal fields; clients refetch details through the API. This avoids streaming customer PII and makes the fan-out O(subscribers of that topic), not O(all subscribers).
- The broadcasting triggers and the `realtime.messages` policies belong to the database project. Topic names and payload shapes are part of `CONTRACT.md`, so every independent cafe project subscribes the same way.

### 4.9 Auth (addresses W9)
- One shared Supabase Auth pool. A person who works at two cafes is one user with two `cafe_members` rows (correct behaviour).
- Disable public sign-ups for staff; invite-only via control plane/owner.
- **Send Email Hook** to render per-cafe branded invite/reset/OTP emails (template chosen by the `cafe_id` in user metadata or the invite record).
- Every cafe domain is added to the Auth redirect allow-list during provisioning (automate via Management API).
- MFA (TOTP) required for owners and platform admins.
- If customer accounts are added later: identity is platform-wide, but **profile, consent and history are per cafe** (`cafe_customers`). A customer of cafe A is invisible to cafe B, and marketing consent is per cafe (DPDP Act 2023: the cafe is the data fiduciary, the platform is the processor).

---

## 5. Making "a change for one cafe" safe for all the others

With one shared database and N **independent** projects (different repos, owners, release dates, possibly stacks), **the schema is a public contract**. Projects at different versions read and write the same tables at the same time, and the database project can't upgrade them. So the database must never force them to change. Rules:

1. **Expand → migrate → contract.** Never rename or drop in one step. Add the new column/table/`_vN` function → cafe projects adopt it **at their own pace** → once *no* live cafe project uses the old shape (verified, not assumed), drop it in a later release. Until then, keep the old shape working (e.g., a trigger keeping old and new columns in sync).
2. **Additive defaults preserve old behaviour.** A new column is nullable or has a default that reproduces today's behaviour. A new NOT NULL column gets a default that old writers satisfy automatically. A new behaviour is behind a feature flag that defaults **off**.
3. **No new global CHECK lists for business vocabularies** (statuses, order types, payment modes). Validate against platform defaults plus per-cafe config. Cafe projects must render unknown values gracefully, and `CONTRACT.md` says so (fixes W6).
4. **Contract version handshake.** The database exposes `api.contract_info()` → `{version, min_supported, deprecated: [...]}`. Every cafe project records the contract version it was built against, checks it at startup, and logs/alerts when it uses a deprecated element. The database project keeps a register of `cafe → project repo → contract version in use` (and `pg_stat_user_functions` / call logs per tenant role confirm it), so it knows when a "contract" step is safe.
5. **Migrations only through the database project's CI.** Use the Supabase CLI (`supabase db push`), never paste into the SQL editor and never run from a cafe project. Pipeline order: lint → apply to a fresh DB → `tenant_isolation_audit()` = 0 rows → pgTAP isolation suite → **public-contract test suite** (every function and column listed in `CONTRACT.md` for every still-supported version behaves as documented) → staging → production → publish `CHANGELOG.md` + regenerated types (fixes W3). The database project can't run each cafe project's own tests, so the contract suite is what protects them. A cafe project may additionally run its own tests against staging before production migrations.
6. **Tenant-specific data migrations** (e.g., re-pricing one cafe's menu) are ordinary data operations scoped by `cafe_id`, done through that cafe's admin portal or a database-project runbook with an audit log, never schema migrations.
7. **Requests flow one way.** A cafe project that needs a schema change opens a change request with the database project. The database project places it on the customisation ladder (§6), ships it additively, and publishes it. The other cafe projects see a new contract version they can ignore.

---

## 6. The customisation ladder: where an unforeseen requirement goes

Always climb from the bottom; stop at the first rung that fits.

| Rung | Mechanism | Use when | Example | Cost to other cafes |
|---|---|---|---|---|
| **0. Config** | Typed JSON in `cafe_settings` / `branch_settings` (validated **in the database**, e.g. a `CHECK` using Supabase's `pg_jsonschema` extension, so every cafe project gets the same validation) | Behaviour differs only by a value | Tax rate, prep time, delivery radius, minimum order, order-number prefix, receipt footer | None |
| **1. Feature flag** | `plans.features` + `cafe_features` (entitlements) | A shared module should be on for some cafes only | WhatsApp notifications, reservations, loyalty, multi-branch | None (module dormant) |
| **2. Custom field** | `attributes JSONB` + `custom_field_definitions` (+ GIN or expression index if filtered) | Extra scalar data on an existing entity; not joined, rarely aggregated | "Table number", "spice level", "allergen note", "FSSAI lic. no.", "gift message" | None |
| **3. Optional module table** | New shared table(s) with the §4.3 template, gated by a flag | Needs relational integrity, querying, reporting, or volume | Reservations, loyalty ledger, inventory/recipes, KDS tickets, table QR sessions, delivery partners | An empty table; one migration |
| **4. Core change** | Additive change to a core table/flow (§5 rules) | The requirement is clearly generalisable (≥2 cafes likely) | Per-item tax rate (alcohol vs food GST), item modifiers/add-ons, multiple price lists | Backward-compatible by rule |
| **5. Bespoke integration** | Code in **that cafe's own project** + `tenant_integrations(cafe_id, kind, config, secret_ref)`; data kept in a namespaced extension table `ext_kv(cafe_id, namespace, key, value jsonb)` or the cafe's own system | Truly one-off (a cafe's own ERP/accounting, a franchise HQ feed) | Push sales to the cafe's Tally/ERP | None |
| **6. Silo** | §4.7 | Physical separation is itself the requirement | Enterprise chain with a contract clause, residency, extreme load | None |

**Never:** per-cafe columns in core tables (`floresta_loyalty_points`), per-cafe tables/schemas in the shared DB, `IF cafe_id = '…'` branches inside database functions (use flags/config instead), or DDL issued from a cafe project.

**Freedom inside a cafe project:** anything that doesn't touch the shared schema needs no one's permission. That includes UI, pages, admin-portal layout, its own caching, its own integrations, and its own non-shared storage (e.g., a CMS for its marketing pages). The ladder governs only what goes into the shared database.

**Workflow customisation** (the most common divergence) is config, not code: model order workflows as data, e.g. `cafe_settings.order_workflow = {"statuses": [...], "transitions": {...}, "kitchen_stage": "preparing"}` with platform defaults. `api.update_order_status_v1` validates transitions against it, so the rule is the same whichever cafe project calls it.

---

## 7. Scalability plan

### 7.1 Rough volume model (to size decisions, not a forecast)
| Cafes | Orders/cafe/day | Orders/year | Order items/year (×4) |
|---|---|---|---|
| 50 | 150 | ~2.7 M | ~11 M |
| 500 | 200 | ~37 M | ~150 M |
| 2,000 | 250 | ~180 M | ~730 M |

A single well-indexed Postgres handles the first two rows comfortably on a mid-size compute tier. The third row needs partitioning/archival and probably a second cell.

### 7.2 Staged levers (apply when the metric says so, not before)
1. **Now (day 1):** tenant-leading indexes on every hot path; tenant-first PKs; UUIDv7 ids; pagination everywhere; per-tenant statement timeouts and connection limits; per-cafe rate limits (keys prefixed by `cafe_id`, as the reference does); daily rollup tables (`daily_sales(cafe_id, branch_id, day, …)`) so dashboards never scan raw orders.
2. **~20–50 M rows in `orders`:** archive orders older than N months into a partitioned `orders_history`, or partition `orders`/`order_items` (hash on `cafe_id` or range on `created_at`). Tenant-first PKs make this possible without rewriting keys.
3. **Analytics load competes with checkout:** move admin analytics to a read replica.
4. **One project near its compute ceiling, or many thousands of tenants:** open **cell 2** (new Supabase project, same migrations). The control plane's `tenant_placements` routes new tenants. Move heavy tenants via §4.7.
5. **Platform-wide reporting across cells:** a small warehouse fed by logical replication / scheduled exports.

### 7.3 Noisy-neighbour controls
- Role-level `statement_timeout` / `CONNECTION LIMIT` per tenant (§4.4).
- Per-cafe API rate limits and request budgets; heavier limits on export/report endpoints.
- Bulk operations (menu import, CSV export) run as background jobs with per-tenant concurrency of 1.
- Metering table (`usage_daily(cafe_id, orders, api_calls, storage_bytes, wa_messages)`) feeds billing and catches abuse.

---

## 8. Risk register and unforeseen scenarios

| # | Scenario | Likelihood | Impact | Mitigation in this design |
|---|---|---|---|---|
| R1 | One cafe's deployment secrets leak (env file, CI log, contractor laptop) | Medium | Critical under service-role; contained here | Per-tenant DB role (§4.2); no service role outside control plane; secret rotation runbook per tenant |
| R2 | RLS policy bug exposes cross-tenant rows | Low–Med | Critical | `tenant_isolation_audit()` in CI; generated policies via `enable_tenant_rls`; **pgTAP isolation suite**: for every tenant table, as cafe A's role/user, SELECT/INSERT/UPDATE/DELETE of cafe B rows must fail; composite FKs; app wrapper as second lock |
| R3 | `SECURITY DEFINER` function forgets the tenant filter | Medium | High | All definer functions in `private` schema, `search_path=''`, take no tenant id from callers on backend paths (derive from `backend_cafe_id()`/`auth.uid()`), reviewed by checklist; advisor clean |
| R4 | A cafe needs a field/flow nobody planned | High | Low | Customisation ladder (§6) |
| R5 | A global schema change breaks an older cafe deployment | Medium | High | Expand/contract, contract-version handshake, versioned `api` functions, public-contract test suite, register of which project uses which version (§5) |
| R5b | Independent projects implement the same business rule differently (totals, discounts, statuses) and corrupt shared data or reports | High (without §4.6) | High | Rule-bearing writes only through `api` functions; constraints and triggers as backstop; cafe roles get no direct `INSERT/UPDATE` on rule-bearing columns (e.g., `orders` totals) |
| R5c | A cafe project is abandoned or no longer maintained, pinning an old contract version forever | Medium | Medium | Published support window per contract version (e.g., 6 months after deprecation); after it, the old shape is removed with notice. Deprecation warnings are visible in the cafe's logs via the handshake |
| R6 | One cafe deletes its menu/orders by mistake | Medium | Medium | Soft deletes on business entities; audit log table (`audit_events(cafe_id, actor, action, entity, before, after)`); per-tenant restore tool that replays from a PITR clone into the live DB, `WHERE cafe_id = $1` only |
| R7 | Cafe churns and asks for its data / deletion | High (normal churn) | Medium (legal) | Per-tenant export job (JSON/CSV + images); `offboard_cafe()` sets `status='archived'`, exports, then hard-deletes after the retention window; document that backups age out on the project's schedule |
| R8 | Flash sale at one cafe slows everyone | Medium | Medium | §7.3 controls; move to own cell if chronic |
| R9 | A chain wants franchisees as separate legal entities (own GSTIN, payouts) | Medium | Medium | Already modelled: GSTIN/UPI per branch; if franchisees need *isolation from each other*, make each franchise its own cafe under a `cafe_groups` parent for HQ reporting (read-only cross-cafe role) |
| R10 | Two cafes merge, or a cafe is acquired by a chain | Low | Medium | Tenant keys are immutable by design; merges are a control-plane script that copies rows with new `cafe_id` under audit, never an UPDATE of tenant keys |
| R11 | Need a marketplace / aggregator app across cafes | Medium (long-term) | High value | Pool model supports it directly: a separate platform role with read access to *published* menu data only, never orders/customers |
| R12 | Data residency or a "dedicated DB" contract clause | Low | Medium | Silo escape hatch (§4.7) |
| R13 | Supabase outage or pricing change | Low | High | Standard Postgres + migrations + SQL access layer (no lock-in to PostgREST-only features on the backend path); documented restore-to-plain-Postgres drill |
| R14 | Staff member works at two cafes and sees the wrong one | Medium | Medium | Deployment pins the cafe; membership checked per cafe; admin UI always shows the active cafe/branch; switching cafes = switching domains |
| R15 | Auth emails show the wrong brand / magic links redirect to the wrong cafe | Medium | Low–Med | Send Email Hook with per-cafe templates; redirect allow-list automation; per-cafe sender domains |
| R16 | Realtime fan-out or leakage across tenants | Medium | Medium | Broadcast private channels with topic auth (§4.8); minimal payloads |
| R17 | Storage object served to wrong tenant | Low | Medium | Paths `cafes/<cafe_id>/…`; write policies check membership on the path's cafe id; public bucket only for genuinely public assets (menu images); private bucket for invoices/exports with signed URLs |
| R18 | Per-tenant secrets (WhatsApp tokens, payment keys) mixed up | Medium | High | `tenant_integrations` with secrets in Supabase Vault (or the deployment's env), referenced by id; never returned to the browser |
| R19 | Platform admin impersonation abused | Low | High | Platform access only through the database project's operator tooling (or a separate platform-admin project), never through a cafe project; MFA; every cross-tenant action written to `audit_events` with reason |
| R20 | Migration partially applied / environments drift | Medium (high today) | High | CLI-managed migration history, CI-only apply, drift check job comparing `supabase_migrations.schema_migrations` with the repo |

---

## 9. Concrete starting point for Floresta

Two independent tracks. Floresta depends on the database project only through the published contract.

**Track A — the database project (`Cafe_Platform_Database`, standalone)**
1. **Create the database project** (own repo, Supabase CLI, `config.toml`), with the §4.5 layout. Copy this ADR there as the authoritative version.
2. **Create the Supabase projects:**
   - **Production** ("platform DB, cell 1") and a separate **staging** project with identical settings. Local development uses `supabase start`. Migrations go local → staging → production and are never applied by hand.
   - Region close to the customers (e.g., Mumbai `ap-south-1` for Indian cafes). This is hard to change later.
   - A paid plan so the project never pauses, with daily backups and the PITR add-on once real orders flow.
   - Latest Postgres version offered (≥ 15 is required for the composite-FK `SET NULL (column)` syntax used in §4.3).
3. **Project settings, set once and recorded in `provisioning/PROJECT_SETTINGS.md`:**
   - Auth: public sign-ups **off**; TOTP MFA on; leaked-password protection on; custom SMTP; Send Email Hook for per-cafe branding.
   - Data API exposed schemas: `public` + `api` only.
   - Extensions: `pgcrypto`, `pg_jsonschema`, `pg_stat_statements`; `pgtap` for tests.
   - Storage buckets: public `menu-images` and private `cafe-private`, both with `cafes/<cafe_id>/` paths.
4. **Clean baseline from the template (greenfield, so there is no legacy to preserve).** Write migration 0001 directly in the target shape:
   - Control-plane tables: `plans`, `cafes`, `cafe_features`, `tenant_placements`, `tenant_db_roles`, `usage_daily`, `audit_events`.
   - Tenant tables per §4.3: tenant-first PKs, composite FKs, no global `CHECK` vocabularies, soft deletes, `attributes`.
   - Both policy families (`authenticated`, `cafe_backend`); the `private` helper schema; the `api` schema (§4.6); Broadcast realtime; the extended `tenant_isolation_audit()`.
   - **Port the logic of the reference project's migrations, don't copy the files.** Its tenancy rules, helpers, triggers and guards are sound. Its history (pre-tenancy migrations, deprecated columns, compatibility wrappers, legacy backfills) must not come along, and weaknesses W4–W8 are fixed from the first migration.
5. **Spike (½–1 day), before writing much else:** connect with a custom login role through Supavisor transaction mode from a server route (e.g., `postgres.js` or Drizzle with `prepare: false`) and verify RLS via `session_user`. If it fails, adopt the data-gateway fallback (§4.2) and record that in ADR-002.
6. **Tests + CI:** seed **two** fictional cafes, never Floresta alone, so every test proves isolation. Then:
   - pgTAP isolation suite: every table × every role × every command.
   - Invariant tests: totals, numbering, transitions.
   - Public-contract tests.
7. **Provisioning:** `provision_cafe()` creates the cafe, default branch, settings, owner membership, **tenant DB role + generated password** (shown once), Auth redirect URL and storage prefix. Provision Floresta with it as the first real tenant.
8. **Publish contract v1:** `CONTRACT.md`, `CHANGELOG.md`, generated `database.types.ts`. **Before v1 is published the schema may change freely. From v1 on, the §5 expand/contract rules apply**, because from then on another project depends on it.

**Greenfield traps to avoid**
- **Designing the core around Floresta.** Floresta is tenant #1, not the product. Anything Floresta-specific goes through the §6 ladder from day 1, exactly as it would for cafe #10. Before adding a core column, ask "would a second, different cafe need this?"
- **Skipping isolation tests because only one cafe exists.** The second fictional cafe in the seed is what keeps the design honest.
- **Leaving the service-role key in a cafe project "until later".** Floresta's env never contains it (Track B step 2).

**Spicy Garden (out of scope for now, decided separately)**
- It stays on its **own legacy Supabase project**, unchanged, and keeps working. That project now holds a single tenant, so the service-role exposure there is limited to Spicy Garden's own data. **No new cafe is ever provisioned into the legacy project.**
- Joining the platform DB later means:
  1. A one-time **import script** mapping the legacy schema to the new one. UUIDs are kept; counters are recomputed; legacy-only columns go into `attributes` or are dropped.
  2. Spicy Garden's code switches to its tenant role and the `api` functions. That is a code change inside the Spicy Garden project.
  3. A short write-freeze and cutover.
- Its schemas differ, so this is a migration project of its own, not the simple tenant copy of §4.7.

**Track B — Floresta (`Website_026_Floresta`, independent full-stack project)**
1. Its own repo, stack, frontend, backend and admin portal. It contains **no** migrations for the shared database.
2. Env: Supabase URL + anon/publishable key (admin login), the **Floresta tenant DB role** connection string (server only), `CAFE_ID`. No service-role key.
3. Copy `database.types.ts` for contract v1; check `api.contract_info()` at startup.
4. Storefront backend: reads via its tenant role; checkout via `api.place_order_v1`; status/realtime via the contract's topics.
5. Admin portal: Supabase Auth (user JWT) → RLS-confined reads + `api.*` functions for rule-bearing writes.
6. Anything Floresta needs in the shared database goes to the database project as a change request through the §6 ladder. Record each decision (which rung, and why) in the database project's `CHANGELOG.md` so the next cafe can reuse it. Everything else is Floresta's own business.
7. **Timing:** Floresta's design and pages can start right away. Data-bound features build against the database project's local stack or staging while the contract is still pre-v1, accepting that names may change until v1. Floresta goes live only on contract v1 or later.

---

## 10. Consequences

**Positive:** cafe projects are truly independent (any stack, any design, any release date); one shared schema and cheap tenants; onboarding in seconds; database-enforced isolation with per-tenant credentials, so one project's leak or bug stays inside that cafe; business rules implemented once in the database, so shared data stays consistent whichever project writes it; per-cafe divergence without schema forks; a clear path to silos and cells.

**Negative / accepted trade-offs:**
- More logic lives in SQL/PL/pgSQL. It needs pgTAP tests and someone comfortable writing it.
- Code that each cafe project needs (cart, admin screens) is written per project. That duplication is accepted as the price of independence, and it is safe because the database rejects anything that breaks the shared rules.
- The database project carries a contract with versioning, deprecation windows and a register of versions in use. Removing anything is slow by design.
- Two DB access paths (user JWT for admin, tenant role for backend) must both be tested.
- Per-tenant restore is a tool you build, not a dashboard button.
- Shared Auth configuration needs hooks for per-cafe branding.

**Revisit this ADR if:** a regulatory regime requires physical separation for most tenants; average tenant size grows to where most cafes would justify their own compute; or the Supavisor custom-role spike fails *and* the gateway fallback proves unacceptable.

---

## 11. Revision history

### Rev. 2 — 2026-12-01: aligned with "completely separate full-stack projects sharing one database"

Revision 1 assumed a shared codebase (monorepo with shared `packages/`, cafes as thin `apps/`). That conflicts with the requirement that each cafe is an independent full-stack project and **only the database is shared**. Changes:

| Rev. 1 said | Why it was misaligned | Rev. 2 says |
|---|---|---|
| Header + §4: "a single shared core codebase" | Cafes share no code | Only the database is shared. Business invariants live in the DB (§4.6) |
| TL;DR 5: admin portal, order engine, migrations in one monorepo | Same | TL;DR 5–6: independent projects; schema owned by a standalone database project |
| §4.5: monorepo layout (`packages/`, `apps/floresta`) | Floresta must be its own project, not a folder in a shared repo | §4.5: sibling projects; `Cafe_Platform_Database` owns migrations and publishes a contract (docs + generated types that projects copy) |
| W2: "per-cafe fork is a weakness" | Separate projects are intended | W2 reframed: the real risk is shared-data rules implemented N times in app code |
| Order engine/pricing in a shared `packages/core` | No shared packages exist to hold it | `api.*_v1` versioned SQL functions as the single implementation (§4.6); cafe roles can't write rule-bearing columns directly (§4.4) |
| §5: migrations from the monorepo; "contract tests for every deployed app version" | The DB project can't build or test other projects | §5: CI in the database project only; public-contract test suite; `api.contract_info()` handshake; versions-in-use register; one-way change requests |
| §6: config validated in `packages/core`; bespoke code in `apps/<cafe>` | Same | Config validated in the DB (`pg_jsonschema`); bespoke code in the cafe's own project; explicit "freedom inside a cafe project" |
| "Control plane" as an app in the monorepo | Same | Control plane = the database project's operator tooling (a platform-admin UI, if ever built, is another independent project) |
| §9: one plan; "fresh, squashed" baseline | Ignored that Spicy Garden is already a live tenant and that Floresta is a separate track | §9: Track A (database project, baseline pulled from the live DB if shared, additive only) and Track B (Floresta, consumer of contract v1) |
| Added | — | R5b (rule drift across projects), R5c (abandoned project pinning an old contract) |

Unchanged, because it was already independent of how code is organised: the choice of pooled row-level isolation, the rejection of table-per-tenant and schema-per-tenant, DB-per-tenant as an escape hatch only, per-tenant DB roles instead of the service-role key, the table template, realtime, auth, scalability, and the rest of the risk register.

### Rev. 3 — 2026-12-01: the shared database is a new Supabase project

Decision: the platform database is a **new, dedicated Supabase project**, not Spicy Garden's existing one.

| Area | Change |
|---|---|
| Header | Records the shared database as a new project ("platform DB, cell 1"), with Floresta as the first tenant |
| §4.5 | Spicy Garden stays on its legacy project; its migrations folder is reference material only |
| §9 Track A | "Pull the live schema" path removed. Added: production + staging projects; region, plan and Postgres version; one-time project settings; a clean baseline that ports the reference *logic* but not its history; free schema changes until contract v1 and expand/contract after; greenfield traps; Spicy Garden's possible later join as a separate import project |
| §9 Track B | Added timing: Floresta can start now against local/staging, and goes live on contract v1 |

No change to the architecture decision itself.
