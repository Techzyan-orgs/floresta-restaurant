# Floresta — Independent Security & Production-Readiness Audit

**Date:** 2026-12-09
**Scope:** this repository (Next.js 16.5 storefront + admin portal) and the shared database repo `Cafe_Platform_Database` (migrations 0001–0018, edge function `staff-accounts`, provisioning scripts).
**Method:** I read the code and SQL directly and did not rely on the README or `docs/PRODUCTION_READINESS_AUDIT.md` (which calls the project production-ready; this audit disagrees). I also ran the automated checks: `tsc` passed, ESLint passed, vitest passed 63/63, and `npm audit --omit=dev` found 0 vulnerabilities.

## Verdict: **NOT production-ready**

The application layer is careful. The database computes all prices, TLS is verified, Turnstile fails closed, and the bill, CSV export and JSON-LD output are escaped. The authorization model in the shared database, however, trusts the lowest staff role far too much. The GST handling creates legal exposure, and several launch placeholders are still in place. Fix the items marked **BLOCKER** before taking real orders.

Severity scale: **Critical / High / Medium / Low**. **BLOCKER** means "fix before launch".

---

## 1. Security — Authorization (database / RLS)

### S1. Staff can rewrite prices that every order uses — **High, BLOCKER**
- **Where:** migration 0004 grants `insert, update` on `branch_menu_overrides` to `authenticated` for the whole table. The staff-level policies in 0005 allow writes for any cafe member. `api.place_order` (0002, later revised in 0008, 0013 and 0016) prefers `price_override` when it exists.
- **Scenario:** a staff member (the lowest role) runs `supabase.from('branch_menu_overrides').upsert({branch_id, item_id, price_override: 0})` from the browser console. Both web and counter orders for that dish now cost ₹0. Nothing is audited and there is no lower or upper bound.
- **Fix:**
  ```sql
  revoke insert, update on public.branch_menu_overrides from authenticated;
  grant insert (branch_id, item_id, is_available), update (is_available)
    on public.branch_menu_overrides to authenticated;
  -- price changes only through a manager-gated SECURITY DEFINER function:
  create function api.set_price_override_v1(p_branch uuid, p_item uuid, p_price numeric)
  returns void language plpgsql security definer set search_path = '' as $$
  begin
    if not private.has_branch_role(p_branch, 'manager') then raise exception 'FORBIDDEN'; end if;
    if p_price is not null and (p_price <= 0 or p_price > 100000) then raise exception 'BAD_PRICE'; end if;
    insert into public.branch_menu_overrides(branch_id,item_id,price_override) values (p_branch,p_item,p_price)
      on conflict (branch_id,item_id) do update set price_override = excluded.price_override;
    insert into private.audit_events(...) values (...);  -- record who/old/new
  end $$;
  ```

### S2. Any staff member can bulk-export all customer personal data — **High, BLOCKER (DPDP)**
- **Where:** the RLS read policies on `cafe_customers`, `orders` (phone, delivery address) and `audit_events` use `private.auth_cafe_ids()` with no role check. The "managers only" rule exists only in the UI (`src/app/admin/contacts/page.tsx:140`, `useLoader(isManager ? load : noop)`).
- **Scenario:** a staff member who is leaving calls `supabase.from('cafe_customers').select('*')` and `from('orders').select('customer_phone,delivery_address')`, and gets every customer of every branch.
- **Fix:** require `private.has_cafe_role(cafe_id,'manager')` on `cafe_customers` and `audit_events` reads. Scope `orders` reads to `branch_id in (select private.auth_branch_ids())`, and limit staff to recent orders (for example `created_at > now() - interval '2 days'`). Serve history and export through a manager-only RPC that writes an audit row.

### S3. Managers can redirect payments and change tax and workflow settings — **High, BLOCKER**
- **Where:** `branch_settings` update policy (manager): `upi_vpa`, `gstin`, `order_prefix`. `cafe_settings` (manager): `tax_rate`, `prices_include_tax`, `order_workflow`. The admin UI writes `upi_vpa` directly (`src/app/admin/timing/page.tsx:160`).
- **Scenarios:**
  - A rogue manager changes `upi_vpa` to their own VPA, and the storefront's UPI QR code now pays them.
  - A manager adds a custom workflow status such as `void`. The manager-only cancellation check covers only `cancelled` after `pending`/`confirmed`, so staff can then move paid orders to `void`.
- **Fix:** add a `BEFORE UPDATE` guard trigger that raises unless `private.has_cafe_role(cafe_id,'owner')` whenever `upi_vpa`, `gstin`, `order_prefix`, `tax_rate`, `prices_include_tax` or `order_workflow` change. Validate `order_workflow` against a fixed set of terminal states. Treat any terminal non-`completed` status as manager-only in `api.update_order_status`. Audit every settings change, and send the owner an email or WhatsApp alert when the VPA changes.

### S4. Two-step verification is effectively optional for owners and managers — **High**
- **Where:** `private.mfa_satisfied()` returns `true` when the user has no verified factor.
- **Scenario:** a phished owner password is enough for full control of a tenant, including staff, settings and PII.
- **Fix:** inside `private.auth_cafe_ids()` / `has_cafe_role()`, require `(auth.jwt()->>'aal') = 'aal2'` for roles `manager` and above, with a grace period after enrolment. Enforce enrolment in the admin UI.

### S5. Staff can change cafe-wide availability, not just their branch — **Low**
- **Where:** `api.set_item_availability_v1` toggles `menu_items.is_available`, which applies to the whole cafe.
- **Fix:** write to `branch_menu_overrides.is_available` for the caller's branch instead.

### S6. Owners can demote or remove other owners — **Medium**
- **Where:** `api.set_cafe_member_v2` / `remove_cafe_member` (0011).
- **Fix:** forbid changing or removing an owner unless the caller is that owner, or a platform admin is acting. Always keep at least one owner.

---

## 2. Security — Authentication & accounts (shared Supabase Auth)

### A1. The reset page lets a signed-in session change the password without the current one — **Medium**
- **Where:** `src/app/admin/reset/page.tsx:19-21`. Any `?code=` query parameter counts as a recovery link. The "current password" re-check (`verifyPassword`, `src/lib/supabase/browser.ts:32`) runs only in the client.
- **Scenario:** someone with brief access to an unlocked admin tab opens `/admin/reset?code=x`, sets a new password and locks out the owner.
- **Fix:** in the Supabase dashboard, turn on **Secure password change**, which requires a recent login. For non-recovery changes, call `supabase.auth.reauthenticate()` and pass the nonce to `updateUser`. Accept recovery mode only after a `PASSWORD_RECOVERY` auth event, never because of a URL parameter.

### A2. Cross-tenant email enumeration and adding people without consent — **Medium**
- **Where:** `set_cafe_member_v1/v2` and the `staff-accounts` edge function look up any email in the shared `auth.users`. The difference between `USER_NOT_FOUND` and `account_created` reveals whether an email belongs to any tenant.
- **Scenarios:**
  - An owner of tenant A probes which emails exist at tenant B.
  - An owner silently attaches another cafe's employee to their own cafe.
- **Fix:**
  - Use an invite flow: create a pending membership and let the invitee accept it through an emailed link.
  - Return the same response whether or not the account exists.
  - Rate-limit the edge function per caller.
  - Force a password change on first login for temporary passwords (`app_metadata.must_change_password`).

### A3. Shared Auth project risks — **Medium**
- **Where:** every tenant shares the redirect allow-list, email templates and password policy. Sign-in CAPTCHA can be turned off (`NEXT_PUBLIC_AUTH_CAPTCHA=false` in `.env.example`). The minimum password length is enforced only in the client.
- **Scenario:** if any tenant's domain is taken over, it is still on the allow-list, so password-recovery links for staff of every tenant can be redirected to it.
- **Fix:**
  - Allow-list exact URLs only (no wildcards), and review the list whenever a tenant is offboarded.
  - Turn on Auth CAPTCHA at the project level.
  - Set the server-side minimum password length to 12 or more, with the leaked-password check.
  - Longer term, consider one Auth project per tenant or a custom-domain SSO.

### A4. XSS would mean full admin takeover — **Medium (defence in depth)**
- **Where:** the CSP has `script-src 'self' 'unsafe-inline'` (`next.config.ts:24`), and the admin session lives in localStorage (`storageKey: "floresta_admin_auth"`, `browser.ts:16`). I found no XSS sink today.
- **Fix:** use a nonce-based CSP generated in `proxy.ts` and drop `'unsafe-inline'` for scripts. Move the admin session to `@supabase/ssr` httpOnly cookies, or at least shorten the JWT lifetime.

### A5. The idle lock is client-side only — **Low**
- **Where:** `IdleLock.tsx`. The tokens are still valid and refreshable while the screen is locked.
- **Fix:** call `signOut({scope:'local'})` when the lock fires, or shorten the refresh-token lifetime and turn on inactivity timeouts in Auth.

---

## 3. Security — Public endpoints & abuse

### P1. WhatsApp opt-in can be forged — **Medium (DPDP / WhatsApp policy)**
- **Where:** `src/app/api/whatsapp/optin/route.ts`. Anyone can subscribe or unsubscribe any phone number.
- **Fix:** verify with an OTP (or confirm through a WhatsApp reply) before you store consent. Record how and when consent was given.

### P2. Fake cash-on-delivery orders and self-reported UPI payments — **Medium**
- **Where:** `src/app/api/orders/route.ts`. Orders are protected only by Turnstile and rate limits. The phone number is never verified, and "paid by UPI" is the customer's own claim.
- **Fix:**
  - Verify the phone with an OTP for cash-on-delivery orders, or for first-time numbers.
  - Cap cash-on-delivery order value.
  - Mark UPI orders "awaiting verification" until staff confirm the payment, or use a payment gateway with a webhook.

### P3. `/api/client-errors` can be abused for log and alert flooding — **Low**
- **Where:** `src/app/api/client-errors/route.ts`. It needs no login, and a request with no `Origin` header passes `isCrossSite`.
- **Fix:** require a same-origin `Origin` or `Sec-Fetch-Site` header, rate-limit per IP with `api.rate_limit_hit`, cap the body size, and sample before forwarding to the alert webhook.

### P4. `/api/admin/revalidate` membership check skips MFA and subscription checks — **Low**
- **Where:** `src/app/api/admin/revalidate/route.ts`. It checks membership through the `user_id = auth.uid()` policy and has no rate limit.
- **Fix:** check through `private.has_cafe_role` (which enforces MFA and subscription), or through an `api.can_revalidate()` RPC, and add a rate limit.

### P5. Rate-limit IPs can be spoofed when not on Vercel — **Low**
- **Where:** `src/lib/server/security.ts`. When `TRUSTED_IP_HEADER` is not set, the client controls the forwarded IP header.
- **Fix:** fail closed in production if the platform is not Vercel and `TRUSTED_IP_HEADER` is unset.

---

## 4. Security — Multi-tenant platform (shared database)

### T1. A compromised tenant role can degrade every tenant — **Medium**
- **Where:** `t_floresta` has direct SQL access. It can:
  - insert keys without limit into the shared `private.rate_limits` table through `api.rate_limit_hit` (cleanup is a random 1% job);
  - send heavy queries (5 s statement timeout, 20-connection limit);
  - read `pg_catalog`, including the role names of other tenants.
- **Fix:**
  - Partition or prefix rate-limit keys by `cafe_id`, cap rows per cafe, and run cleanup with `pg_cron` instead of at random.
  - Set a per-role `work_mem` and a lower `statement_timeout`.
  - `revoke select on pg_catalog.pg_roles/pg_authid-like views` where possible, and name tenant roles without revealing the business.

### T2. Realtime and broadcast leaks — **Low**
- **Where:** the booking broadcast includes the customer's name, which contradicts the README. Staff restricted to one branch receive events for every branch.
- **Fix:** broadcast IDs only and let clients refetch under RLS. Use per-branch topics (`cafe:<id>:branch:<id>:orders`).

### T3. Provisioning file contains a real owner email — **Low**
- **Where:** `Cafe_Platform_Database/provisioning/floresta/01_*.sql`.
- **Fix:** move it to an untracked env or seed input before that repo is version-controlled or shared.

---

## 5. Compliance / Legal

### L1. GST is charged twice on tax-inclusive prices — **Critical, BLOCKER**
- **Where:**
  - Floresta's provisioning sets `prices_include_tax = true`.
  - The staff "Add GST" toggle (0013) and the web GST setting (0016) add 5% on top of the price.
  - The checkout shows `subtotal + webGst` (`src/components/cart/OrderModal.tsx:95, 636`).
- **Scenario:** a ₹500 dish (GST already included) is billed at ₹525, so the customer pays GST twice. That is consumer-law and GST exposure.
- **Fix:** when `prices_include_tax` is true, back-calculate `taxable = total / 1.05` and `gst = total - taxable`, and do not add GST on top. Have one function compute tax for both counter and web orders.

### L2. Tax invoices are issued without a GSTIN — **Critical, BLOCKER**
- **Where:** `src/config/site.ts:98` has `gstin: ""`. Invoice numbers are still issued (0015), and the bill prints "Tax Invoice" (`src/lib/admin/bill.ts`).
- **Scenario:** collecting GST or issuing tax invoices without registration is an offence under the CGST Act.
- **Fix:** keep the GSTIN in one place (`branch_settings.gstin`, owner-only per S3) and validate its format. Have the database refuse GST and invoice numbering when no valid GSTIN is set. If you are not registered, print "Bill of Supply".

### L3. Launch placeholders — **High, BLOCKER**
- **Where:** `src/config/site.ts`:
  - `fssaiLicence: "to be added"` (line 96). Displaying the FSSAI licence is mandatory for food businesses.
  - The legal entity name, contact email and URL are still `example.com` placeholders.
  - `deliveryPincodes: null`, so the site accepts delivery to any pincode in India.
  - `upiVpa: null`.
- **Fix:** fill in the real values. Make the production build fail if any placeholder remains (add a check in `src/lib/server/env.ts` or a test).

### L4. No data-retention or erasure process (DPDP Act 2023) — **Medium**
- **Fix:**
  - Publish the retention periods.
  - Add a scheduled job that anonymises old orders, customers and `audit_events`.
  - Add an `api.erase_customer_v1` RPC for data-principal requests.
  - Name a grievance officer in the privacy policy.

---

## 6. Functionality / Business logic

| # | Issue | Where | Fix |
|---|---|---|---|
| F1 | **The delivery PIN is lost on long addresses.** The client keeps 380 characters of street and appends `, PIN xxxxxx`. The database truncates to 300 characters, so the PIN is the part that gets cut. **High** | `src/lib/orderInput.ts:68` vs `place_order` | Store the PIN in its own column. Cap the street at 280 characters, or make the client limits match the database. |
| F2 | **Silent truncation.** Notes accept 600 characters (the database keeps 500) and names accept 120 (the database keeps 80). | `orderInput.ts` vs SQL `left(...)` | Use the same limits on both sides and reject over-long input instead of truncating it. |
| F3 | **The storefront price can differ from the charged price.** The menu shows `menu_items.price`, but orders use `price_override`. Overrides are also ignored for dishes with variants. | `src/data/menu/repository.ts:113`; `api.place_order` | Select `coalesce(o.price_override, i.price)` for the default branch. Apply the override (or a per-variant override) consistently. |
| F4 | **The checkout GST estimate ignores coupons.** It is calculated on the subtotal before the discount. | `OrderModal.tsx:95` | Compute it on `subtotal - discount`, or better, show the server's quote. |
| F5 | **Menu edits are not atomic.** Saving an item makes separate writes for the item, the variant upsert and the variant delete. A failure part-way leaves inconsistent variants. | `src/app/admin/menu/page.tsx` | Use one `api.save_menu_item_v1(jsonb)` SECURITY DEFINER transaction. |
| F6 | **The admin only handles a single branch.** It always uses the default branch (`AdminProvider.tsx:188`, `.limit(1)`), so multi-branch plans cannot be managed. | AdminProvider | Add a branch picker and scope all queries by `branch_id`. |
| F7 | **Idempotency replay doesn't check the payload.** The same key with a different cart returns the first order. | `api.place_order` | Store a hash of the request and return `IDEMPOTENCY_CONFLICT` on a mismatch. |
| F8 | **Coupons have no usage limits**, either per customer or in total. | offers / coupons (0018) | Add `max_uses` and `max_uses_per_phone`, and enforce them in `place_order` under row lock. |
| F9 | **Booking status changes are not audited.** | reservations (0010) | Add an audit trigger. |

---

## 7. Performance & scalability

| # | Issue | Fix |
|---|---|---|
| R1 | **Orders page** (`src/app/admin/orders/page.tsx:199`) re-fetches up to 5,000 orders with their items on *every* realtime event, in every open tab. | Apply the change from the realtime payload incrementally (or refetch only that one order). Page by date and debounce. |
| R2 | **Analytics page** pulls up to 20,000 orders with items into the browser (`fetchAll` max, `browser.ts:88`). It is slow on phones, and the PII ends up in browser memory. | Use database-side aggregate RPCs (`api.sales_summary_v1(from,to,grain)`), backed by indexes on `(cafe_id, created_at)`. |
| R3 | **Order route** runs a `to_regprocedure` lookup on every order. | Check once at startup, or cache it in module scope. |
| R4 | **Cache fills.** `withDb` opens a new TLS connection for each cache fill. On top of that, each server instance holds a postgres.js pool of up to 5 connections plus 1 subscription client. Against the role's 20-connection limit, a few serverless instances will exhaust it. | Reuse the shared pool for cache fills. Set `max: 2` per instance on serverless, and size the role limit to match the instance count. |
| R5 | **Proxy subscription check** runs once a minute per instance, can stall a cold start for up to 5 s, and fails open. | Use a shorter timeout (≤800 ms) and serve the last known state. Decide deliberately whether to fail open or closed. |
| R6 | **RLS and trigger costs.** The realtime policy calls `has_cafe_role(...)` without a `(select …)` wrapper, so it runs once per row. `sync_member_name_to_orders` scans orders without an index. `audit_events` grows without limit. | Wrap the call as `(select private.has_cafe_role(...))`. Add an index for the column that `sync_member_name_to_orders` filters on. Partition `audit_events` by month and set a retention policy. |

---

## 8. Reliability, operations & testing

| # | Issue | Fix |
|---|---|---|
| O1 | **The database README lists only migrations 1–14**, but there are 18. A fresh setup would miss GST (0016), invoice numbering (0015), order creator names (0017) and repeating offers (0018). **High, BLOCKER** | Make the migrations folder the single source of truth and apply it with `supabase db push`. |
| O2 | **Migrations are pasted into the SQL editor by hand.** There is no migration history table, and `Cafe_Platform_Database` is **not a git repository**. **High, BLOCKER** | `git init`, use the Supabase CLI migration history, and protect the main branch. Apply migrations from CI. |
| O3 | **No database tests.** Nothing tests RLS, `api.*` functions or isolation between tenants. CI never runs migrations, and there are no end-to-end tests of ordering. **High** | Add pgTAP tests (staff cannot write prices, tenant A cannot read B, and so on) running against `supabase start` in CI, plus a Playwright happy-path test for ordering. |
| O4 | **No backup, point-in-time recovery (PITR) or disaster-recovery plan is documented.** **High, BLOCKER** | Turn on PITR, document RPO/RTO, and rehearse a restore. |
| O5 | **Monitoring is basic.** Alert throttling is in memory, per instance, and there is no error-tracking service. | Add Sentry or similar and uptime checks on `/` and `/api/orders`. Throttle alerts in a shared store. |

---

## 9. What is done well (verified)
- All prices and totals are computed in the database. The client cannot set a price on public orders.
- Database TLS is verified against the pinned Supabase CA (`src/lib/dbTls.ts`).
- Turnstile fails closed in production.
- The printed bill, the CSV export (formula injection is neutralised) and the JSON-LD output are escaped. Offer CTA links are validated.
- Writes go through SECURITY DEFINER functions with `search_path` set. The subscription gate and the tenant resolution by `session_user` are sound.
- `npm audit` is clean, and typecheck, lint and all 63 tests pass.

## 10. Launch blockers (in order)
1. L1 and L2: stop the double GST, and stop issuing tax invoices without a GSTIN.
2. S1 and S3: lock down price overrides and the payment, tax and workflow settings.
3. S2: restrict customer personal data to managers and the relevant branch.
4. L3: replace the placeholders (FSSAI, legal entity, contact details, delivery PINs, UPI ID).
5. O1, O2 and O4: version-control and automate migrations, and turn on PITR backups.
6. F1: stop the delivery PIN from being truncated.
7. S4: require MFA for managers and owners.
