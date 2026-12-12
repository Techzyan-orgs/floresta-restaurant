# Floresta: production-readiness audit

Date: 2026-12-05 · Scope: everything in this repository (storefront, API routes, proxy, admin portal, config, scripts, assets, build tooling). The shared database (`Cafe_Platform_Database`: RLS policies, `api.*` functions) is a separate repo and was **not** reviewed; items that depend on it are marked **[verify in DB]**.

> **Part 1** (this top section) is the remediation status after the fixes on 2026-12-05, and the manual steps that remain.
> **Part 2** (from "Original audit" down) is the audit as first written, kept for reference.

# Part 1: Remediation status (2026-12-05)

## Verdict after the fixes

**The code is production-ready, apart from the owner data that's still missing and the configuration steps listed under "Manual steps" (most importantly: Turnstile keys, an order-alert channel, the real domain).** Without those settings the app stays safe rather than unsafe: in production the public forms refuse requests until the Turnstile keys are set, so the order tray falls back to WhatsApp, and the server logs each missing setting at start-up as a `[config] ERROR` line.

| Check (after the fixes) | Result |
|---|---|
| `tsc --noEmit` | 0 errors |
| `eslint .` | 0 problems |
| `vitest run` | 49 tests in 4 files, all pass (new) |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `next build` (Next 16.5.0) | succeeds, 26 routes; repeated runs stable |
| Database TLS with certificate verification | connects (tested against the live pooler) |
| Browser check (dev server) | storefront, order tray, tray reconciliation, legal pages, 404, admin sign-in/reset pages, security headers and API validation all behave as intended; console clean |
| Homepage weight | HTML 1.28 MB → 737 KB, RSC payload 547 KB → 279 KB |

**What I could not verify, and why:**
- Admin pages behind sign-in (orders, menu, analytics, lock screen, security page). I have no test account, and entering real staff credentials isn't something I do. They pass typecheck, lint and build.
- Placing a real order or booking end to end. It would write a real order into the live database. All validation paths before the database were tested.
- Turnstile, Telegram/WhatsApp alerts and password-reset emails. They need keys and settings that aren't configured yet.

**Checked in the database repo (read only).** Several "[verify in DB]" items turned out to be already enforced there:
- Accounts with two-step verification enrolled must present an aal2 session; this is enforced in every RLS helper (`private.mfa_satisfied`, migration 0004).
- Only managers can give discounts on counter orders (`MANAGER_REQUIRED` in `create_staff_order_v1`).
- Bookings in the past, or more than 6 months ahead, are rejected (`create_reservation_v1`).
- WhatsApp opt-ins can only be read, updated or deleted by managers.
- The tenant role can't write orders directly, and can't read them at all.
- The photo bucket is limited to 2 MB per file and WebP/JPEG/PNG, and managers can only write to their own cafe's folder.

One gap was found there: `place_order_v1` doesn't check that the dish's **category** is active (see the optional database step below).

## Status of every finding

Legend: ✅ fixed in code · 🟡 fixed in code, needs a setting or data from you · ⏸ kept as is on request · 🔧 needs a change outside this repo

### Critical
| ID | Status | What was done |
|---|---|---|
| C1 | 🟡 | `site.url` now comes from `NEXT_PUBLIC_SITE_URL` (placeholder fallback kept); start-up check warns while it's missing. Legal pages have their own canonical URLs, and the sitemap lists them. |
| C2 | ✅ / ⏸ | Claims that contradicted the menu are removed: pastas, breakfasts, bakes, croissants, "Continental", and the "best … in Kolkata" superlatives. The search placeholder now uses real dishes. Owner data (email, Instagram/Facebook links, unconfirmed occasion perks, payment methods) is kept as is, as requested. |
| C3 | 🟡 | New `/privacy` (DPDP Act notice), `/terms` and `/refund-policy` pages (drafts). They're linked from the footer, the order tray, the booking form and the opt-in card. The FSSAI number, legal entity name and grievance officer read from `site.legal` and are placeholders until you provide them. |
| C4 | 🟡 | The bot check now **fails closed in production** when keys are missing: forms answer 503 and the tray offers WhatsApp instead. Tokens are bound to their form (`action`), and the check runs **before** any rate-limit counter. `TURNSTILE_DISABLED=true` is an explicit, logged emergency switch. |
| C5 | 🟡 | New-order alerts go to **Telegram** (new, free) and/or the WhatsApp Cloud API (Graph version now configurable). Failed alerts raise an operational alert. A missing alert channel is a start-up `[config] ERROR`. The admin lock screen keeps the chime and counts running. (The tenant role can't read orders, so a server-side "still pending after N minutes" re-alert needs a DB change; see the optional steps.) |

### High
| ID | Status | What was done |
|---|---|---|
| H1 | ✅ | The Turnstile widget exposes `reset()`; the tray, booking form and opt-in card reset it after every unsuccessful submit and block submits without a token. The widget renders only while its dialog is open. |
| H2 | ✅ | Order of checks is now: bot check → shape validation → rate limits → database. With no usable IP there's no shared `"unknown"` bucket; that request just isn't IP-limited. |
| H3 | ✅ / 🟡 | IP source: `TRUSTED_IP_HEADER` if set, `x-real-ip` on Vercel, otherwise the **last** `x-forwarded-for` entry, validated with `isIP`. Self-hosting: set the header (manual step 8). |
| H4 | ⏸ | Kept optional, as requested. See "Is a strong password enough?" below. Managers without it get a dismissible "turn on two-step verification" banner. |
| H5 | ✅ | Orders and Bookings CSV exports are visible and allowed for managers and the owner only (WhatsApp export already was). |
| H6 | ✅ | A password change needs the current password, checked on a throw-away session so the real one isn't touched, and then signs out every other device. Removing two-step verification needs the password. The password-reset page accepts only an emailed recovery link, so an unattended signed-in screen can't be used to set a new password. |
| H7 | ✅ | `next.config.ts` sends CSP, HSTS, X-Frame-Options DENY / `frame-ancestors 'none'`, nosniff, Referrer-Policy, Permissions-Policy and COOP, and drops `X-Powered-By`. The CSP needs `'unsafe-inline'` for scripts: the pages are prerendered, so a per-request nonce isn't possible without making every page dynamic. External scripts, frames, connections and images are still limited to the listed origins. |
| H8 | ✅ | All three database clients verify the server certificate against Supabase's root CA, which is bundled (`src/lib/dbTls.ts`) and can be overridden with `DATABASE_CA_CERT`. Tested: `ssl: "require"` → `rejectUnauthorized: true` connects. Confirm the fingerprint in manual step 7. |
| H9 | ✅ | The idempotency key is tied to a fingerprint of the whole order; any change to the tray, address, coupon etc. gets a new key. A replayed order is shown as "already placed" with its real total. |
| H10 | ✅ | The tray is reconciled with the live menu on every load and change. Prices, names and diet marks are refreshed, sold-out/removed dishes and options are dropped with a notice, invalid lines are discarded, and a tray older than 3 days is cleared. Verified in the browser. |
| H11 | ✅ | A DB read failure is cached for 30 s at most (not like real data), raises an operational alert, and switches ordering to WhatsApp, because the bundled menu's ids/prices may not match the DB. During `next build` it fails the build instead of baking in the fallback. |
| H12 | ✅ | New `fetchAll()` reads in pages of 500, used by Analytics, WhatsApp, Orders, Bookings, Menu and the counter-order menu. Shows a note if a hard cap (20 000; 5 000 for orders) is reached. |

### Medium
| ID | Status | What was done |
|---|---|---|
| M1 | ✅ (🔧 optional) | Menu save order: insert the dish (new) → upsert options → delete dropped options → update the dish. A failure part-way never leaves a dish without options; the list reloads and the error names the step. Fully atomic saves need a DB function (optional step D2). |
| M2 | ✅ / 🟡 | Admin pages say so when the storefront couldn't be refreshed. Multi-instance self-hosting needs a shared cache; Vercel or a single instance avoids this (manual step 8). |
| M3 | ✅ | `readJsonObject()` rejects `null`, arrays, primitives and bad JSON with 400. Tested. |
| M4 | ✅ | Body size is checked against `content-length` first, then enforced while streaming. Tested with 413. |
| M5 | ✅ | The hero says "Open daily …" only when every day has the same hours; otherwise it shows the first group and links to the timings. |
| M6 | ✅ | The Christmas FAQ and date tiles use real hours and dated closures ("No, we're closed on Christmas Day…" when it applies). Unconfirmed claims are removed, and the veg count includes veg options. |
| M7 | ✅ (🔧 optional) | The storefront menu query joins only active categories. The DB still accepts orders for such dishes (optional step D1). |
| M8 | ✅ | Revenue = completed, non-refunded orders. In-progress orders, cancelled and refunded are shown separately. |
| M9 | ✅ | The Active tab shows every unfinished order regardless of age. |
| M10 | ✅ | New `not-found.tsx`, `error.tsx`, `global-error.tsx`; crashes are reported to the server. |
| M11 | ✅ / 🟡 | `src/instrumentation.ts`: start-up config check, plus every unhandled server error logged as JSON and posted to `ALERT_WEBHOOK_URL`. Failed orders/bookings, DB fallbacks, failed alerts and browser crashes (`/api/client-errors`) are alerted too. Uptime monitoring is manual step 9. |
| M12 | ✅ / 🟡 | Vitest with 49 tests (order validation, phone parsing, cart reconciliation/expiry, hours, closures, bookings, Christmas roll-over, IP handling, CSRF, body parsing, Turnstile fail-closed, env check, CSV). A GitHub Actions CI workflow runs audit, typecheck, lint, tests and build. Commit/push is manual step 12. |
| M13 | ✅ | Footer forest moved to a cached `/night-forest.svg`, and leaf/vine coordinates rounded: HTML −42 %, RSC −49 %. |
| M14 | ✅ | The offer banner renders on the server (countdown digits fill in after load). The closure banner uses the phase computed with the cached data, plus a height estimate, so neither shifts the layout. |
| M15 | ✅ / 🔧 | Clearer UPI wording ("we mark it paid once we see the payment"), and the UPI ID with a copy button for desktop. Verified payments need a payment gateway (optional step D5). |
| M16 | 🟡 / 🔧 | Delivery now asks for a 6-digit pincode (validated in the browser and on the server), with an optional allow-list (`site.ordering.deliveryPincodes`, owner data). A delivery fee needs a DB change (optional step D4). |
| M17 | ✅ | WhatsApp hand-off keeps the tray until "I've sent it", offers "Open WhatsApp again", and falls back to same-tab navigation if the pop-up is blocked. |
| M18 | ✅ | The tray blocks ordering while the cafe is closed. Bookings check date, past times, 6-month limit, opening hours (including past-midnight hours) and closure dates, both in the browser and in the API. The DB checks past/6-month too. |
| M19 | ✅ | Already enforced by the DB (verified); the UI shows the discount controls to managers only. |
| M20 | ✅ | `WHATSAPP_GRAPH_VERSION` (default v23.0); failures are alerted. |
| M21 | ✅ | Idle lock (`NEXT_PUBLIC_ADMIN_LOCK_MINUTES`, default 30) plus a "Lock screen" button. While locked, no customer data is rendered, chime and counts keep running, and unlocking needs the password. The lock survives reloads and covers all tabs. |
| M22 | 🟡 | Login, password checks and reset support Supabase Auth CAPTCHA (`NEXT_PUBLIC_AUTH_CAPTCHA=true` after enabling it in Supabase, manual step 6). |
| M23 | ✅ / 🟡 | "Forgot your password?" sends a reset email, with the same answer whether or not the account exists. `/admin/reset` accepts only a recovery link and asks for the authenticator code if enrolled. Add the redirect URL in Supabase (manual step 6). |
| M24 | ✅ | Stray `.next` files deleted; `.gitignore` now ignores `.next/` anywhere. |
| M25 | ✅ | `checkEnvironment()` runs at start-up: missing keys, a service-role key used as the anon key, half-configured Turnstile, no alert channel, placeholder domain, missing IP header. |

### Low
| ID | Status | What was done |
|---|---|---|
| L1 | ✅ | Subscription answer cached for 60 s per instance. |
| L2 | ✅ | The `GET /api/reservations` and `GET /api/whatsapp/optin` checks are gone; availability is part of the cached storefront settings. |
| L3 | n/a | `server-only` can't load in the proxy (not a React Server environment); the module has no `NEXT_PUBLIC_` values, so nothing can reach a browser bundle. Documented in the file. |
| L4 | ✅ | Photo URLs are accepted only from this project's Supabase host. |
| L5 | ✅ | CSV also neutralises a leading tab or carriage return (tested). |
| L6 | ✅ | Turnstile is rendered only while its dialog is open. |
| L7 | ✅ | Storage writes wrapped in try/catch. |
| L8 | ✅ | Footer "from ₹X" uses available dishes and their cheapest option. |
| L9 | ✅ | The Christmas campaign rolls over every year (25 Nov → 1 Jan IST); tested across years. |
| L10 | ✅ | A DB read failure during `next build` fails the build. |
| L11 | ✅ | `robots.txt` `host` is a host name. |
| L12 | ✅ | `food-011.webp` 1.08 MB → 103 KB (same size and dimensions). |
| L13 | ✅ | `engines` (Node ≥ 20.9), `.nvmrc` (22), `@types/node` 22. |
| L14 | ✅ | next 16.5.0, react/react-dom 19.3.1, lucide-react 1.87.0, tailwind 4.3.5, eslint-config-next 16.5.0 (pinned). |
| L15 | ✅ | A modal closes on the backdrop only when the press started there. |
| L16 | ✅ | Page scroll is locked while a modal is open. |
| L17 | ⏸ | Reverted on request: the Google map loads automatically again (lazily, when scrolled to); the privacy policy says so. |
| L18 | ✅ | New-dish ids are checked against removed dishes too. |
| L19 | ✅ | "Removed dishes" list with Restore (comes back switched off). |
| L20 | ✅ | Cart and booking providers moved into the storefront page; admin and legal pages don't load them. |
| L21 | ✅ / 🟡 | Countdown is `role="timer"` with its digits hidden from screen readers (no announcement every second). A full accessibility test (axe/Lighthouse, NVDA/VoiceOver) is manual step 13. |
| L22 | ✅ | Reviews heading reads "Tell us about your visit" until real ratings exist. |

## Is a strong password enough for the admin portal? (H4)

Two-step verification stays optional, as requested. What protects an account that uses only a password now:

- **Unattended screens:** idle lock (30 min), password needed to unlock. A new password needs the current one, and the reset page can't be used from a signed-in session. A password change signs out all other devices.
- **Bulk data theft:** CSV exports are limited to managers/owner. Staff see orders and bookings only one screen at a time.
- **Password guessing:** Supabase Auth rate limits. CAPTCHA can be switched on (manual step 6), and "leaked password protection" can be enabled on paid Supabase plans.
- **What a password alone does NOT stop:** a phished or reused password gives that person full access to customer names, phone numbers and addresses (and, for a manager, menu, prices, offers and exports) from anywhere.

**Assessment:** a unique, 12+ character password is an acceptable minimum for **staff** accounts, given the lock screen and the export restriction. For **owner and manager** accounts it is not enough on its own: they can change prices and export the whole customer list. The database already requires the second step for any account that has turned it on. Recommendation: owner and managers turn it on (2 minutes, manual step 10). Staff can stay password-only.

## Manual steps

### A. Before launch (required)

**1. Provide the missing owner data** (edit `src/config/site.ts`):
1. `contact.email`, `contact.instagramUrl`, `contact.instagramHandle`, `contact.facebookUrl`, `contact.facebookName`.
2. `legal.fssaiLicence` (14 digits), `legal.businessName`, `legal.grievanceOfficer`, `legal.grievanceEmail`; update `legal.policiesUpdated` when the policies change.
3. Confirm or edit `highlights` and `occasions` (e.g. "GST invoices", "Group seating up to 20", "Laptop-friendly tables") and `paymentAccepted` in `src/lib/seo.ts`.
4. Optional: `ordering.deliveryPincodes`, e.g. `["700059", "700101", "700052"]`.
5. Have the owner (or their CA/lawyer) read `/privacy`, `/terms` and `/refund-policy` and adjust the time limits and retention periods.

**2. Set the real domain:** in the host's environment variables, `NEXT_PUBLIC_SITE_URL=https://<your-domain>` (no trailing slash). Redeploy.

**3. Cloudflare Turnstile (bot protection; the forms stay closed without it):**
1. Sign in at dash.cloudflare.com → **Turnstile** → **Add widget**.
2. Name "Floresta"; add the production domain(s) (and `localhost` for testing); mode **Managed**.
3. Copy the **Site key** → `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, and the **Secret key** → `TURNSTILE_SECRET_KEY` (both on the host and in `.env.local`).
4. Redeploy. On the site, open the order tray: the check appears above the button.

**4. New-order alerts (at least one channel):**
- *Telegram (recommended: free, instant):*
  1. In Telegram, message **@BotFather** → `/newbot` → pick a name → copy the token → `TELEGRAM_BOT_TOKEN`.
  2. Create a group (e.g. "Floresta kitchen"), add the bot and the staff phones.
  3. Send any message in the group, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` in a browser and copy `"chat":{"id":…}` (a negative number) → `TELEGRAM_CHAT_ID`.
  4. Redeploy and place a test order: the group gets "🛎️ New order FL-…".
- *WhatsApp Cloud API (optional, in addition):* in Meta Business Manager create a WhatsApp app, then set `WHATSAPP_ACCESS_TOKEN` (permanent system-user token), `WHATSAPP_PHONE_NUMBER_ID` and `CAFE_ALERT_WHATSAPP`. Create and get approval for a **utility** template with body parameters {{1}} order ref and {{2}} total, and set `WHATSAPP_ORDER_TEMPLATE`.

**5. Operational alerts:** create an incoming webhook (Slack: *Apps → Incoming Webhooks*; Discord: *Channel → Integrations → Webhooks*; Google Chat: *Space → Apps & integrations → Webhooks*) and set `ALERT_WEBHOOK_URL`. Failed orders, DB outages, crashes and an incomplete configuration are posted there.

**6. Supabase dashboard** (project → Authentication):
1. **URL Configuration:** Site URL = `https://<your-domain>`; add `https://<your-domain>/admin/reset` (and `http://localhost:3000/admin/reset` for testing) to **Redirect URLs**.
2. **Emails → SMTP Settings:** set up a custom SMTP sender (the built-in one is rate-limited and for testing only), so reset emails arrive.
3. **Sessions:** set an inactivity timeout (e.g. 7 days) and/or a time-box.
4. Optional: **Attack Protection → CAPTCHA** → Turnstile with the same keys as step 3, then set `NEXT_PUBLIC_AUTH_CAPTCHA=true`. Optional on paid plans: **Leaked password protection**.

**7. Confirm the database certificate:** Supabase → Project Settings → Database → SSL Configuration → **Download certificate**. Its SHA-256 fingerprint must be `80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA`. Check it in PowerShell:

```powershell
(New-Object System.Security.Cryptography.X509Certificates.X509Certificate2 "$HOME\Downloads\prod-ca-2021.crt").GetCertHashString("SHA256")
```

If it differs, paste the downloaded file's contents into `DATABASE_CA_CERT`. Then run `npm run check:db`: all checks must pass.

**8. Hosting:**
1. Recommended: **Vercel**. Import the Git repository; set every variable from `.env.example`; Node 22. Nothing else needed for IPs or caching.
2. Self-hosting instead: run **one** `next start` instance (or configure a shared cache handler), behind a reverse proxy with HTTPS. Set `TRUSTED_IP_HEADER` to the header the proxy writes (`x-real-ip` for nginx with `proxy_set_header X-Real-IP $remote_addr;`, `cf-connecting-ip` behind Cloudflare).
3. Serve one canonical host (redirect `floresta.in` ↔ `www.floresta.in`), or list both in `ALLOWED_ORIGINS`.
4. After deploying, read the start-up log: there must be no `[config] ERROR` lines.

### B. Soon after launch (recommended)

9. **Uptime monitoring:** UptimeRobot / Better Stack (free tiers). Monitor `https://<domain>/` and `https://<domain>/privacy` every 5 minutes, alerting to the owner's phone.
10. **Two-step verification for owner and managers:** each signs in → **Account Security** → *Set up authenticator app* → scan the QR code → enter the code.
11. **Smoke test in production** (in this order):
    1. Place a real takeaway order.
    2. Check that the Telegram/WhatsApp alert arrives.
    3. Accept it in Admin → Orders.
    4. Make a booking and confirm it in Admin → Bookings.
    5. Sign up for WhatsApp offers.
    6. Use "Forgot your password?" with a staff email.
    7. Leave the portal idle for 30 minutes (lock screen).
    8. Cancel or delete the test records.
12. **Version control and CI:** make the first commit, push to a **private** GitHub repository, and check that the "CI" workflow passes. (I haven't committed anything; tell me if you want me to.)
13. **Accessibility pass:** run Lighthouse (Chrome DevTools → Lighthouse → Accessibility) on `/` and `/admin/login`, and try the order tray with a screen reader (NVDA on Windows / VoiceOver on iPhone).

### C. Optional database improvements (in `Cafe_Platform_Database`, shared with other cafes, so deliberately not changed from here)

- **D1:** in `api.place_order_v1`, reject dishes whose category is inactive (join `menu_categories … and is_active`).
- **D2:** an `api.save_menu_item_v1(p_cafe_id, p_item jsonb, p_variants jsonb)` function, so a dish and its options save in one transaction.
- **D3:** an `audit_events` row for each CSV export, and a security-definer function that returns orders still `pending` after N minutes. That would let a scheduled job re-alert the kitchen.
- **D4:** a delivery fee (and per-pincode minimum) in `branch_settings`, applied by `place_order_v1`.
- **D5:** a payment-gateway integration (Razorpay / Cashfree / PhonePe PG) with a webhook that sets `payment_status = 'paid'`, if verified online payment is wanted.

---

# Part 2: Original audit

## Verdict (original)

**Not production-ready.** The code is well-structured, and the core design is sound: the database prices orders, RLS isolates tenants, and no service-role key is used. But the site still has placeholder domain and business data, legal pages and the FSSAI licence number are missing, bot protection is off, there are no security headers, and several checkout bugs would hit real customers.

What passed:

| Check | Result |
|---|---|
| `tsc --noEmit` | 0 errors |
| `eslint .` | 0 problems |
| `npm audit` | 0 vulnerabilities |
| `next build` | succeeds (21 routes) |
| Tests | none exist (see M14) |

Things done well (keep them): server-side pricing via `api.place_order_v1`, idempotency keys, per-IP/per-phone rate limits, JSON-LD `<` escaping, open-redirect guard on `/admin/login?next=`, allow-listed offer CTA links, CSV formula neutralisation, the cache-tag allow-list on `/api/admin/revalidate`, and `server-only` on the DB modules.

Severity scale: **Critical** = launch blocker · **High** = fix before launch · **Medium** = fix soon after launch · **Low** = hardening and cleanup.

---

## Summary

| ID | Severity | Category | Finding |
|---|---|---|---|
| C1 | Critical | SEO / config | Production domain is a placeholder (`floresta.example.com`) |
| C2 | Critical | Accuracy / legal | Placeholder and false business claims are published |
| C3 | Critical | Legal / compliance | FSSAI licence missing; no privacy, terms or refund pages |
| C4 | Critical | Security / abuse | Bot protection off; fake orders can flood the kitchen |
| C5 | Critical | Functional / ops | New orders can go unnoticed (no out-of-band alert) |
| H1 | High | Functional | Turnstile token never reset → retries always fail |
| H2 | High | Security / DoS | Phone rate-limit can be used to lock a customer out |
| H3 | High | Security | Client IP is taken from spoofable headers |
| H4 | High | Security | Admin two-step verification is optional |
| H5 | High | Security / privacy | Lowest role (staff) can bulk-export customer PII |
| H6 | High | Security | Password change needs no re-authentication |
| H7 | High | Security | No security headers (CSP, HSTS, framing) |
| H8 | High | Security | Database TLS does not verify the server certificate |
| H9 | High | Functional | Idempotency key reused after the tray changes |
| H10 | High | Functional / accuracy | Cart prices and availability never refreshed |
| H11 | High | Functional / accuracy | Silent fallback to bundled menu on DB errors |
| H12 | High | Accuracy | Admin lists and analytics silently truncated |
| M1–M25 | Medium | various | see below |
| L1–L22 | Low | various | see below |

---

## Critical

### C1. Production domain is a placeholder
- **Where:** `src/config/site.ts:29` (`url: "https://floresta.example.com"`), which feeds `src/app/layout.tsx` (`metadataBase`, canonical, Open Graph), `src/app/sitemap.ts`, `src/app/robots.ts`, `src/lib/seo.ts` (JSON-LD `@id`, `url`, `logo`, `image`).
- **Cause:** The value was never replaced; it is hard-coded rather than read from the environment.
- **Impact:** Every canonical URL, `og:url`, sitemap entry and structured-data URL points to a domain that is not the site. Google may drop the real pages as non-canonical, and link previews break.
- **Fix:** Read it from `NEXT_PUBLIC_SITE_URL` (or set the real domain), and make the build fail when the value contains `example.com`.

### C2. Placeholder and inaccurate business content is published
- **Where:**
  - `site.ts:48` email `hello@floresta.example.com` (also in JSON-LD).
  - `site.ts:51,54`: `instagramUrl: "https://instagram.com/"` and `facebookUrl: "https://facebook.com/"` (navbar, footer and contact links go to the Instagram/Facebook home pages); `instagramHandle` is unconfirmed.
  - `site.ts:86-147`: highlights and occasions are marked PLACEHOLDER: "croissants and cakes baked every morning", "GST invoices", "Group seating up to 20", "Laptop-friendly tables".
  - `src/lib/seo.ts:79`: `paymentAccepted` is a placeholder; `servesCuisine` includes "Continental", which the menu doesn't offer.
  - `src/components/sections/MenuSection.tsx:23` advertises "all-day breakfasts, pastas, bakes", and `MenuExplorer.tsx:95` has the search placeholder "coffee, brunch, pasta, bakes". The menu (`menu.normalized.json`) has no breakfast, pasta, bakery or cake items.
  - `src/lib/seo.ts:10-15`: "Best … cafe" superlatives in the title and description.
- **Cause:** Template copy carried over and never confirmed with the owner.
- **Impact:** Misleading claims to consumers (Consumer Protection Act 2019 / CCPA guidelines on misleading advertisements), broken social links, wrong structured data.
- **Fix:** Confirm every PLACEHOLDER with the owner, delete claims that aren't true, and add a build-time check that fails while `PLACEHOLDER` or `example.com` remain in `site.ts`.

### C3. Regulatory and legal pages are missing
- **Where:** `src/components/layout/Footer.tsx:143` shows "FSSAI Lic. No. to be added". There is no `/privacy`, `/terms` or `/refund-policy` route.
- **Cause:** Not built yet.
- **Impact:** Food businesses, including those selling online, must display their FSSAI licence number. The site collects names, phone numbers, delivery addresses and WhatsApp marketing consent (`/api/orders`, `/api/reservations`, `/api/whatsapp/optin`) with no privacy notice. The DPDP Act 2023 requires a notice and a purpose statement, and WhatsApp Business policy requires a privacy policy for opt-ins. Taking UPI advance payments with no refund or cancellation policy invites disputes.
- **Fix:** Add the FSSAI number. Add Privacy Policy, Terms of Use and Refund & Cancellation pages, link them from the footer, the order tray and the opt-in card, and set a data-retention rule for customer PII.

### C4. Bot protection is disabled, so fake orders can flood the kitchen
- **Where:** `.env.local` has `TURNSTILE_SECRET_KEY` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY` empty. `src/lib/server/security.ts:48-49` returns `true` (pass) when the secret is missing.
- **Cause:** Turnstile is optional and fails open.
- **Impact:** `/api/orders` is public, phone numbers aren't verified, and the per-phone limit is bypassed with random numbers. The per-IP limit (10/min) is bypassed with proxies or IPv6 rotation, or by spoofing (H3). A script can place hundreds of fake delivery orders that staff must triage. Bookings and opt-ins (fake marketing consents for real people's numbers) have the same problem.
- **Fix:** Configure Turnstile, and make `verifyTurnstile` fail closed when `NODE_ENV === "production"` and the secret is missing. Consider OTP for first-time delivery numbers, a cap on concurrent `pending` orders per phone/IP, and a global "pending orders" circuit breaker.

### C5. New orders can go unnoticed
- **Where:** `src/lib/server/notify.ts` (WhatsApp alert disabled: env vars empty). `src/components/admin/AdminProvider.tsx` (sound is off by default, `SOUND_KEY` must be `"on"`; browsers block audio until a click; background tabs are throttled; desktop notifications need permission).
- **Cause:** The only alert channel is an admin browser tab that is open and has been clicked.
- **Impact:** The customer sees "Order placed! … with our kitchen" (`OrderModal.tsx:180-187`) while nobody at the cafe knows. Food gets missed and customers complain.
- **Fix:** Configure the WhatsApp alert with an approved template (plain text only delivers inside a 24-hour window). Add an escalation: if an order is `pending` for more than N minutes, re-alert by SMS or call and tell the customer. Prompt staff to enable sound on first load, and show a persistent "alerts off" banner.

---

## High

### H1. Turnstile token is never reset after a failed submit
- **Where:** `src/components/ui/TurnstileWidget.tsx` (no `reset`), `OrderModal.tsx:116-166`, `ReservationModal.tsx:87-124`, `WhatsAppOptInPrompt.tsx:86-113`.
- **Cause:** Turnstile tokens are single-use. The server verifies the token (`api/orders/route.ts:55`) before the database validates the order, so any later rejection still consumes the token: invalid coupon, below minimum, closed, sold-out dish, missing address. The client keeps sending the same dead token.
- **Impact:** Once C4 is fixed, every customer whose first attempt fails is stuck on "Please complete the security check" until the widget expires (about 5 minutes). Checkout is effectively broken for them.
- **Fix:** Expose `reset()` from `TurnstileWidget` (keep the `widgetId`), call it and clear the token after every response that isn't a success. Disable submit while the token is null.

### H2. Rate-limit counters let anyone lock a customer out
- **Where:** `api/orders/route.ts:48-53`, `api/reservations/route.ts:36-39`, `api/whatsapp/optin/route.ts:35-38`.
- **Cause:** Per-phone counters are incremented before Turnstile and before any validation. Anyone who knows a number can make 5 requests and block that number from ordering for 10 minutes (bookings: 5 per day; opt-in: 4 per day). When no IP header is present, every client shares the key `orders:ip:unknown`.
- **Fix:** Verify Turnstile first. Count phone attempts only for requests that pass validation (or only count successes). Key on phone + IP. Never fall back to a shared `"unknown"` bucket: reject the request, or use the socket address.

### H3. Client IP is taken from spoofable headers
- **Where:** `src/lib/server/security.ts:8-13` trusts `x-real-ip`, then the first `x-forwarded-for` entry.
- **Cause:** These headers are client-controlled unless the hosting edge overwrites them. Vercel does; `next start` behind a default nginx, Caddy or Cloudflare setup may not.
- **Impact:** Per-IP limits can be bypassed by sending a random `X-Real-IP` with each request.
- **Fix:** Decide the hosting target. On Vercel keep it as is. Self-hosted, configure the proxy to overwrite `X-Real-IP` (or use `CF-Connecting-IP` behind Cloudflare) and read only the header your trusted proxy sets.

### H4. Admin two-step verification is optional
- **Where:** `AdminProvider.tsx:176-180` and `admin/login/page.tsx:40-52` only ask for a code if the user has already enrolled one. `admin/security/page.tsx` lets users remove it.
- **Cause:** MFA is opt-in. ADR-001 (§ "MFA (TOTP) required for owners") says it is mandatory.
- **Impact:** A password-only staff or owner account can read every customer's phone and address and export them.
- **Fix:** For `owner` and `manager` (ideally all roles), redirect accounts without a verified factor to forced enrolment. Enforce it in RLS as well (`(auth.jwt()->>'aal') = 'aal2'` on PII tables). **[verify in DB]** whether migration 0004 already does this.

### H5. Lowest role can bulk-export customer PII
- **Where:** `admin/orders/page.tsx:136-159,280` and `admin/bookings/page.tsx:166,193`: the CSV export button isn't gated by `isManager`. The WhatsApp export is gated.
- **Impact:** Any `staff` login can download every customer's name, phone and address in one click.
- **Fix:** Gate exports to managers, record each export in `audit_events`, and consider masking phones for staff in the list view.

### H6. Password change and MFA removal need no re-authentication
- **Where:** `admin/security/page.tsx:72-83` calls `supabase.auth.updateUser({ password })` using only the current session.
- **Impact:** On a shared kitchen tablet, or with a stolen session token, someone can change the password and lock out the real user.
- **Fix:** Turn on "Secure password change" in Supabase Auth, call `supabase.auth.reauthenticate()` and pass the nonce, or require the current password. Require aal2 to unenroll a factor.

### H7. No HTTP security headers
- **Where:** `next.config.ts` has no `headers()`, and `src/proxy.ts` sets none.
- **Cause:** Not configured.
- **Impact:**
  - No CSP: the admin session (access and refresh tokens) lives in `localStorage` (`storageKey: "floresta_admin_auth"`, `lib/supabase/browser.ts:16`), so any XSS (for example through a third-party script) becomes account takeover.
  - No `frame-ancestors` / `X-Frame-Options`: `/admin` can be framed for clickjacking (status, payment, delete buttons).
  - No HSTS, Referrer-Policy, Permissions-Policy or `X-Content-Type-Options`; `X-Powered-By: Next.js` is exposed.
- **Fix:** Add `headers()` with CSP (nonce-based for the inline theme script; allow `challenges.cloudflare.com`, the Supabase URL/websocket, `www.google.com` for the map frame), `frame-ancestors 'none'` (at least for `/admin`), HSTS, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff` and a Permissions-Policy. Set `poweredByHeader: false`.

### H8. Database TLS does not verify the server certificate
- **Where:** `src/lib/server/db.ts:31`, `src/lib/subscription.ts:29`, `scripts/check-db.mjs:36` all use `ssl: "require"`.
- **Cause:** In postgres.js, `"require"` maps to `rejectUnauthorized: false` (`node_modules/postgres/src/socket.js:22`).
- **Impact:** A network-level attacker can present any certificate and capture the `t_floresta` credentials and traffic.
- **Fix:** Use `ssl: { rejectUnauthorized: true, ca: <Supabase root CA> }` (download it from Supabase → Database settings) or `"verify-full"` with the CA.

### H9. Idempotency key is reused after the tray changes
- **Where:** `OrderModal.tsx:78,128,159`. The key is set once (`??=`) and only cleared on success.
- **Cause:** After a network error, the customer may change the tray, coupon or address and retry with the same key. If the first request did commit (response lost), the database returns `replay` of the **old** order. The UI then shows "Order placed" with the old total and clears the new tray.
- **Fix:** Reset the key whenever the payload changes (derive it from a hash of the lines and fields, or clear it in the `setQuantity`, `add` and field `onChange` handlers). When `replay` comes back, show the replayed order's items and total.

### H10. Cart is never reconciled with the live menu
- **Where:** `src/components/cart/cartStore.ts` (persisted forever in `localStorage` as `floresta_cart_v1`) and `OrderModal.tsx`.
- **Cause:** Line prices, names and availability are snapshots from when the dish was added.
- **Impact:** Stale prices in the tray, the floating bar and the WhatsApp message (`OrderModal.tsx:100-102`); the minimum-order check uses the stale subtotal; sold-out or deleted dishes stay in the tray, and the order is rejected only at submit (consuming the Turnstile token, see H1). Lines without `itemId` pass `load()` validation.
- **Fix:** On mount and whenever `menu` changes, map each line to the current menu: update `unitPrice` and `name`, remove or flag unavailable or missing lines with a message, and validate `itemId`. Add a version or expiry (for example, discard carts older than 24 hours).

### H11. Silent fallback to the bundled menu on database errors
- **Where:** `src/data/menu/repository.ts:145-148` and `src/lib/server/storefront.ts:59-62`.
- **Cause:** Any DB error returns `menu.normalized.json` / `fallback()`, and because the functions are `"use cache"`, that fallback is cached like real data (`cacheLife("minutes")`: up to 1 hour expiry).
- **Impact:** During a DB blip, customers see the shipped menu (prices and IDs may differ from the live DB) while checkout still goes to the DB, so orders fail or prices differ. Settings fall back to `onlineOrdering: false`, which silently switches the site to WhatsApp ordering and default hours, and hides manual "closed" or closure notices.
- **Fix:** In production, throw instead of returning the fallback, so Next keeps serving the last good cached value. Log and alert. Keep the local-file fallback only when the DB isn't configured.

### H12. Admin lists and analytics are silently truncated
- **Where:**
  - `admin/analytics/page.tsx:38` `.limit(5000)` for 7/30/90 days.
  - `admin/whatsapp/page.tsx:55` `.limit(5000)`.
  - `admin/menu/page.tsx:91`, `NewOrderModal.tsx:103`, `admin/bookings/page.tsx:94` `.limit(2000)`.
  - `admin/orders/page.tsx:100,112` `.limit(300)`.
- **Cause:** Supabase's API "Max rows" setting (default 1000) caps responses without an error, and none of the pages check `count` or paginate.
- **Impact:** Analytics revenue, order counts and top dishes undercount; the opt-in list and its CSV are incomplete; the 7-day orders view and its CSV drop older rows. No warning is shown.
- **Fix:** Compute analytics in SQL (an RPC or view returning aggregates). Paginate with `.range()` and `count: "exact"`, and show "showing N of M". **[verify]** the project's Max rows setting.

---

## Medium

### M1. Multi-step admin writes are not atomic
`admin/menu/page.tsx:193-219` saves the item, deletes variants and upserts variants as three separate requests. A failure part-way leaves a dish with no options or mismatched prices, and the storefront can be revalidated in between. Category reordering (`categories/page.tsx:75`) issues N parallel updates. **Fix:** one transactional RPC per save (`api.save_menu_item_v1`) and one for reordering.

### M2. Cache revalidation failures are silent and per-instance
`lib/supabase/browser.ts:24-33` ignores errors and skips silently when no token is present, while the admin shows "The website shows the new timings … right away". With self-hosted multi-instance or serverless deployments, the default in-memory `"use cache"` handler means `revalidateTag` only clears the instance that received the call. **Fix:** check `res.ok` and surface failures. Deploy on Vercel, or configure a shared cache handler (`cacheHandlers` with Redis) for self-hosting.

### M3. Non-object JSON bodies cause unhandled 500s
`api/orders/route.ts:44`, `api/reservations/route.ts:28` and `api/whatsapp/optin/route.ts:30` read `body.customer` / `body.phone` outside `try`. A body of `null` or `1` parses successfully, then throws a TypeError. **Fix:** reject unless `body && typeof body === "object" && !Array.isArray(body)`, or use a schema validator (zod/valibot) for all three routes.

### M4. Request body is fully buffered before the size check
`await req.text()` reads the whole body, and the 20 KB / 4 KB / 2 KB limits are checked afterwards. **Fix:** check `content-length` first, and stream with a byte cap.

### M5. Hero claims "Open daily" with Monday's hours
`components/sections/Hero.tsx:33-34,133-139` uses `hours.mon` for every day and ignores closed days, other days' hours, manual status and closures. **Fix:** use `groupHours()` or today's computed status.

### M6. Christmas FAQ can state wrong facts in rich results
`components/festive/ChristmasSection.tsx:56-73`:
- If Christmas Day has no hours, it renders "Yes … we're open Closed".
- It ignores closure notices and manual status.
- It repeats unconfirmed claims ("group seating for up to 20", "pre-set party menus").
- `vegCount` ignores veg variants.

It is also published as `FAQPage` JSON-LD. **Fix:** conditional wording, closure-aware hours, and confirmed claims only.

### M7. Dishes from hidden categories still appear
`repository.ts:108-117` doesn't filter items by `menu_categories.is_active`. Such dishes count in "All items (N)" and "N delicious dishes", and can appear as the hero pick, Specialties, festive picks and pairing suggestions (and can be ordered if the DB allows it). **Fix:** join and filter on an active category. **[verify in DB]** that `place_order_v1` rejects them.

### M8. Analytics "revenue" is overstated
`admin/analytics/page.tsx:50-52` counts every non-cancelled order, including `pending` (not yet accepted), unpaid and `refunded` ones. **Fix:** define revenue (for example, completed orders minus refunds) and label pending separately.

### M9. Active-orders queue hides older open orders
`admin/orders/page.tsx:103-112`: the Active tab only looks back 2 days, but the pending badge (`AdminProvider.tsx:247-253`) counts all pending orders. The badge can say 3 while the list shows none. **Fix:** no date bound for unfinished orders, or a separate "older open orders" section.

### M10. No error boundaries or custom 404
There is no `error.tsx`, `global-error.tsx` or `not-found.tsx` in `src/app`. A runtime error anywhere (most of the admin is client-rendered) shows Next's default error screen, and there is no branded 404. **Fix:** add all three, with a reset button and a support phone number.

### M11. No observability
There is only `console.*`. Nothing tracks failed orders, DB fallbacks (H11), subscription-check failures, WhatsApp alert failures or client errors. **Fix:** error tracking (Sentry or similar) on server and client, uptime checks on `/` and `/api/orders`, and alerts on 5xx and on order-failure rates.

### M12. No tests, CI or version control history
There are no unit, integration or e2e tests (hours and closure logic, pairing rules, cart store, API validation, checkout flow, admin flows). There is no CI running lint, typecheck and build. `git status` shows every file untracked, with zero commits, so there is nothing to roll back to. **Fix:** make an initial commit and push to a private remote. Add Vitest for `lib/*` and Playwright for checkout, booking and admin order flow, and a CI workflow.

### M13. Oversized homepage
The prerendered `/` is **1.28 MB of HTML (≈288 KB gzipped) plus a 547 KB RSC payload**: about 605 KB of inline flight data (the full menu serialized into several client components) and about 431 KB of 208 inline decorative SVGs (`components/forest/*`). This hurts LCP and INP on mid-range phones and mobile data. **Fix:**
- Turn the decorative SVGs into a sprite (`<use href>`) or CSS backgrounds.
- Pass the menu to client components once (context) instead of to `MenuExplorer`, `FloatingCartBar` and `OrderModal` separately.
- Server-render the collapsed category cards and load dishes on expand.
- Lazy-load below-the-fold sections.

### M14. Layout shift from client-only banners
`SpecialOfferBanner.tsx:26,35` returns `null` until hydration, then inserts a large card under the hero. `ClosureBanner.tsx:21,31` (minute clock `null` on the server) grows the fixed header after hydration. Both hurt CLS. **Fix:** render the card or banner on the server (the offer and closure data are already there) and make only the countdown text client-side.

### M15. UPI "advance" payment is unverified
`OrderModal.tsx:154-158` builds a `upi://pay` link after the order is placed. Nothing confirms payment, the order is accepted regardless, and the link does nothing on desktop. **Fix:** integrate a payment gateway (Razorpay, Cashfree, PhonePe PG) with webhooks that set `payment_status`, or relabel it "pay on confirmation" and show the VPA or a QR code on desktop.

### M16. No delivery-area or delivery-fee rules
Any address is accepted as free-text (≥5 characters), with no pincode or radius check and no delivery charge. **Fix:** a pincode allow-list or distance check, and a delivery fee in `place_order_v1`. **[verify in DB]**

### M17. WhatsApp fallback clears the tray before anything is sent
`OrderModal.tsx:95-114` and `ReservationModal.tsx:73-85` show "sent" and clear the cart right after `window.open`, even if the popup was blocked or the customer never pressed Send. **Fix:** keep the tray until the customer confirms ("I've sent it"), and detect a `null` return from `window.open`.

### M18. Orders and bookings can be sent while closed (WhatsApp mode)
The order tray never checks `computeStatus()`. Online orders rely on the DB rejecting them (after consuming the Turnstile token, see H1). WhatsApp-mode orders go out even when the cafe is closed. Booking date and time have no client check for the past or for opening hours (`ReservationModal.tsx:92`; server `reservations/route.ts:32` checks the format only). **Fix:** block or warn in the UI when closed, add `min`/`max` on the time input, and validate date and time against hours. **[verify in DB]** in `create_reservation_v1`.

### M19. Staff can grant arbitrary discounts on counter orders
`NewOrderModal.tsx` lets any role apply up to a 100% discount with free-text reason. **Fix:** a manager-only role check or a cap, plus an audit trail. **[verify in DB]** `create_staff_order_v1`.

### M20. Pinned WhatsApp Graph API version
`notify.ts:40` hard-codes `v21.0`. Meta retires Graph API versions about 2 years after release (v21.0 dates from late 2024), and alerts will then fail silently (only a `console.warn`). **Fix:** make the version an env var and alert on non-2xx responses.

### M21. Admin sessions never time out
Supabase refresh tokens keep a shared kitchen device signed in indefinitely, with full PII access. **Fix:** configure Auth session time-box and inactivity timeout in Supabase, and add an idle auto-lock in the portal.

### M22. Admin login has no CAPTCHA
`admin/login/page.tsx` relies only on Supabase Auth's built-in rate limits. **Fix:** enable Supabase Auth CAPTCHA (Turnstile) and leaked-password protection.

### M23. No password-reset flow
Staff who forget a password depend on the owner or SQL. **Fix:** "Forgot password" using `resetPasswordForEmail` with a custom SMTP sender.

### M24. Build artefacts inside `src`
`src/components/sections/.next/trace` and `trace-build` exist. `.gitignore` only ignores `/.next/` at the root, so they would be committed. **Fix:** delete them and change the pattern to `.next/`.

### M25. Configuration hazards
- `ALLOWED_ORIGINS` is empty. If both `www.` and apex domains are served, POSTs from the other one are blocked by `isCrossSite` unless they redirect to a single host.
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` without the secret (or the reverse) gives a widget that isn't enforced, or rejects every order.

**Fix:** validate env at startup (one module that fails fast in production with a clear message).

---

## Low

| ID | Category | Where | Issue | Fix |
|---|---|---|---|---|
| L1 | Performance | `src/proxy.ts`, `lib/subscription.ts` | A DB round-trip gates page and API requests on every cache miss (10 s memo per instance; every serverless cold start pays it). Fails open by design. | Longer TTL, or move the flag into cached storefront settings. |
| L2 | Performance | `api/reservations` GET, `api/whatsapp/optin` GET | Dynamic routes running `to_regprocedure` per visitor (the opt-in prompt calls it for every eligible visitor). | Compute once in cached storefront data. |
| L3 | Security hardening | `lib/subscription.ts` | Holds DB credentials but lacks `import "server-only"`. | Add it. |
| L4 | Image config | `lib/admin/photos.ts:9` | `PHOTO_URL` accepts any `https://<host>/storage/v1/object/public/menu-images/…`, but `next.config.ts` only allows this project's host. A pasted foreign URL passes validation and then the image fails (400 from the optimizer; throws in dev). | Restrict the regex to `NEXT_PUBLIC_SUPABASE_URL`'s host. |
| L5 | Security hardening | `lib/admin/csv.ts:8` | Formula neutralisation misses leading tab and carriage-return characters (OWASP CSV injection list). | Add `\t` and `\r` to the prefix check. |
| L6 | Turnstile | `OrderModal.tsx:519` | The widget renders inside the closed `<dialog>` (`display:none`) as soon as the tray has items; Turnstile may fail to render or execute while hidden, and the token can expire before the tray is opened. | Render it only while the dialog is open. |
| L7 | Robustness | `AdminProvider.tsx:364`, `SpecialOfferBanner.tsx:61` | Unguarded `localStorage` / `sessionStorage` writes can throw (storage disabled, quota). | Wrap them in try/catch like elsewhere. |
| L8 | Accuracy | `Footer.tsx:39-42` | "from ₹X" per category includes sold-out dishes and ignores variant prices. | Use available items and variant minimums. |
| L9 | Maintenance | `config/festive.ts` | Campaign dates hard-coded for 2026; the section disappears after 2027-01-01 until edited. | Compute the year from the date, or add a yearly checklist. |
| L10 | Build / ops | `app/page.tsx` | The build prerenders `/` against the live DB, so CI needs DB secrets and network access. If the DB is unreachable during the build, the fallback menu is baked in (H11). | Document it; fail the build on fallback in CI. |
| L11 | SEO | `app/robots.ts:8` | `host` is given a full URL (it expects a host name). | Pass the host name only, or drop it. |
| L12 | Assets | `public/images/gallery/food-011.webp` | 1.08 MB source file (others are about 200 KB). | Re-encode around 1600 px, about 200 KB. |
| L13 | Tooling | `package.json` | No `engines` / `.nvmrc`; `@types/node@20` while local Node is v26. | Pin the Node LTS the host uses and match `@types/node`. |
| L14 | Dependencies | `package.json` | Patch and minor updates available: next 16.5.0, react/react-dom 19.3.1, lucide-react 1.87.0, tailwindcss 4.3.5. `npm audit` is clean today. | Update, rebuild, and add Dependabot or Renovate. |
| L15 | UX | `Modal.tsx:48` | Backdrop click closes the modal, including a text-selection drag that ends outside, which can lose a half-filled checkout form (state is kept, but it is jarring). | Close on `pointerdown` + `pointerup` both on the backdrop. |
| L16 | UX | `Modal.tsx` | Native modal dialogs don't lock page scroll on iOS Safari. | Toggle `overflow:hidden` on `<html>` while open. |
| L17 | Privacy | `LocationContact.tsx:186` | The Google Maps iframe loads Google cookies on first view with no notice. | Click-to-load map, or mention it in the privacy policy. |
| L18 | Admin data | `admin/menu/page.tsx:158` | Duplicate-ID check ignores soft-deleted dishes, so re-adding a removed dish's name fails with a raw primary-key error. | Check deleted rows too, or offer "restore". |
| L19 | Admin data | `admin/menu/page.tsx:127` | Soft-deleted dishes can't be restored from the UI. | Add a "Removed dishes" filter with restore. |
| L20 | Root layout | `app/layout.tsx:95-97` | Admin pages also mount `CartProvider`, `BookingProvider` (with `ReservationModal`) and storefront fonts. | Split the root layout into route groups `(site)` and `admin`. |
| L21 | Accessibility | site-wide | Not tool-audited: contrast of honey/white text on gradients, the 1-second countdown re-rendering inside `aria-label="Time left"`, focus order inside the gallery lightbox. | Run axe and Lighthouse, and test with NVDA and VoiceOver. |
| L22 | Copy | `Footer.tsx:143`, `ReviewsSection.tsx` | "Loved by Kolkata's food lovers / What guests say…" sits above an empty reviews block. | Soften the heading until real reviews exist. |

---

## Not covered by this audit (must be checked separately)

1. **Database repo (`Cafe_Platform_Database`).** RLS on every table (including column-level limits on direct `update`s from the admin: `reservations`, `branch_settings`, `menu_items`, `special_offers`, `whatsapp_optins`), and the `api.*` functions: pricing, coupon rules, hours and closure checks, min order, role checks for discounts, status and payment changes, reservation date validation, and `rate_limit_hit` atomicity. Also aal2 enforcement, Realtime private-channel authorization, the Storage bucket policy (write limited to managers, path prefix = cafe id, size and MIME limits), and the audit trail.
2. **Supabase dashboard settings.** Exposed schemas, Max rows, sign-ups disabled, Auth rate limits, CAPTCHA, leaked-password protection, secure password change, session time-box, SMTP, backups and PITR, network restrictions on the pooler.
3. **Hosting.** Which platform (it decides H3 and M2), TLS and HSTS at the edge, www/apex redirect, environment-variable management, log retention.
4. **Load testing** (checkout and storefront under festive-season traffic), **cross-browser and device testing**, and a **penetration test** of the deployed site.

## Suggested launch order

1. C1, C2, C3: real domain and content, legal pages, FSSAI number.
2. C4 + H1 + H2 + H3: Turnstile on and fail-closed, token reset, rate-limit order.
3. C5: an order-alert channel that doesn't depend on an open browser tab.
4. H7 + H8 + H4 + H5 + H6: headers, DB TLS verification, enforced MFA, export gating, re-authentication.
5. H9 + H10 + H11 + H12: checkout correctness and truthful data.
6. M10–M12: error pages, monitoring, tests, CI and an initial commit. Then the remaining Medium and Low items.
