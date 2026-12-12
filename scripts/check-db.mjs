#!/usr/bin/env node
/**
 * Backend connection check: `npm run check:db` (reads .env.local).
 *
 * Confirms, with Floresta's own login role (TENANT_DATABASE_URL):
 *   1. the Supabase pooler accepts the custom role t_floresta.<ref>
 *   2. the role maps to exactly one cafe (private.backend_cafe_id())
 *   3. the api contract version and storefront status are reachable
 *   4. the menu is imported and visible through RLS
 *   5. tenant isolation: the role sees only its own cafe's rows
 *   6. the role CANNOT write orders directly (only through api.place_order_v1)
 * Nothing is written.
 */
import { readFileSync } from "node:fs";
import postgres from "postgres";

function loadEnv(file) {
  try {
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    /* no file */
  }
}
loadEnv(".env.local");
loadEnv(".env");

const url = process.env.TENANT_DATABASE_URL;
if (!url) {
  console.error("✗ TENANT_DATABASE_URL is not set (copy .env.example to .env.local).");
  process.exit(1);
}

// Same verified TLS as the app (src/lib/dbTls.ts): Supabase's root CA, or DATABASE_CA_CERT
const bundledCa = readFileSync(new URL("../packages/shared/src/lib/dbTls.ts", import.meta.url), "utf8").match(
  /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/
)?.[0];
const ca = process.env.DATABASE_CA_CERT?.trim().replace(/\\n/g, "\n") || bundledCa;
const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 10, ssl: { ca, rejectUnauthorized: true } });
let failed = 0;
const ok = (msg) => console.log(`✓ ${msg}`);
const bad = (msg) => {
  failed++;
  console.error(`✗ ${msg}`);
};

try {
  const [who] = await sql`select session_user as role, (select private.backend_cafe_id()) as cafe_id`;
  ok(`Connected through the pooler as ${who.role}`);
  if (!who.cafe_id) bad("This role is not mapped to a cafe. Run provisioning/floresta/03_backend_role.sql.");
  else ok(`Mapped to cafe ${who.cafe_id}`);
  if (process.env.NEXT_PUBLIC_CAFE_ID && process.env.NEXT_PUBLIC_CAFE_ID !== who.cafe_id) {
    bad(`NEXT_PUBLIC_CAFE_ID (${process.env.NEXT_PUBLIC_CAFE_ID}) differs from the role's cafe (${who.cafe_id}).`);
  }

  const [contract] = await sql`select api.contract_info() as info`;
  ok(`API contract ${contract.info.version}`);

  const [status] = await sql`select api.storefront_status_v1() as s`;
  ok(`Storefront status: ${JSON.stringify(status.s)}`);

  const [menu] = await sql`
    select (select count(*) from public.menu_categories)::int as categories,
           (select count(*) from public.menu_items where deleted_at is null)::int as dishes,
           (select count(*) from public.menu_item_variants)::int as variants`;
  if (menu.dishes === 0) bad("No dishes visible. Run provisioning/floresta/02_import_menu.sql.");
  else ok(`Menu: ${menu.categories} categories, ${menu.dishes} dishes, ${menu.variants} options`);

  const [iso] = await sql`select count(distinct cafe_id)::int as cafes from public.menu_categories`;
  if (iso.cafes > 1) bad(`Isolation problem: this role can see ${iso.cafes} cafes' menus.`);
  else ok("Isolation: only this cafe's rows are visible");

  try {
    await sql.begin(async (tx) => {
      await tx`insert into public.orders (cafe_id, branch_id, order_number, order_ref, customer_name, customer_phone, order_type, subtotal, total)
               values (${who.cafe_id}, gen_random_uuid(), 1, 'X', 'Test', '9000000000', 'takeaway', 0, 0)`;
      throw new Error("ROLLBACK_EXPECTED_DENIAL");
    });
    bad("Direct insert into orders was NOT blocked.");
  } catch (err) {
    if (String(err.message).includes("ROLLBACK_EXPECTED_DENIAL")) bad("Direct insert into orders was NOT blocked.");
    else ok("Direct writes to orders are blocked (orders go through api.place_order_v1 only)");
  }
} catch (err) {
  bad(`${err.message}${err.hint ? ` (hint: ${err.hint})` : ""}`);
  if (/password authentication failed|Tenant or user not found/i.test(err.message)) {
    console.error("  → Check the user is t_floresta.<project-ref>, the password, and that you used the Transaction pooler host (port 6543).");
  }
} finally {
  await sql.end({ timeout: 2 });
}

console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed. The storefront will use the live database.");
process.exit(failed ? 1 : 0);
