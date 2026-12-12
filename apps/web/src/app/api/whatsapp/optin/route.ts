import { NextResponse, type NextRequest } from "next/server";
import { databaseErrorInfo, getDb } from "@shared/lib/server/db";
import { opsAlert } from "@shared/lib/server/notify";
import { clientIp, indianMobile, isCrossSite, readJsonObject, text, verifyTurnstile } from "@shared/lib/server/security";
import { OPTIN_CONSENT_TEXT } from "@/lib/whatsappOptin";

const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: string, status: number, extra?: Record<string, unknown>) =>
  NextResponse.json({ error, ...extra }, { status, headers: NO_STORE });

/**
 * PUBLIC: "Get offers on WhatsApp" (Spicy Garden's opt-in prompt). Stores the
 * guest's name + WhatsApp number through api.whatsapp_opt_in_v1 (migration 0006);
 * managers see and export the list under Admin → Contacts. Nothing is sent from here.
 * Body: { phone, name?, subscribe? (default true), turnstileToken? }
 * Whether opt-ins can be stored is part of the cached storefront settings, so there is no GET.
 */
export async function POST(req: NextRequest) {
  if (isCrossSite(req)) return fail("Cross-site request blocked.", 403);
  const sql = getDb();
  if (!sql) return fail("This isn't available right now. Please message us on WhatsApp instead.", 503);

  const read = await readJsonObject(req, 2_000);
  if ("status" in read) return fail(read.error, read.status);
  const body = read.body;

  const ip = clientIp(req);
  const bot = await verifyTurnstile(body.turnstileToken, ip, "optin");
  if (bot === "unconfigured") return fail("This isn't available right now. Please message us on WhatsApp instead.", 503);
  if (bot === "failed") return fail("Please complete the security check and try again.", 403, { requiresTurnstile: true });

  const phone = indianMobile(body.phone);
  if (!phone) return fail("Please enter a valid 10-digit WhatsApp number.", 400);

  try {
    if (ip) {
      const [{ ok: ipOk }] = await sql<{ ok: boolean }[]>`select api.rate_limit_hit(${`optin:ip:${ip}`}, 3600, 8) as ok`;
      if (!ipOk) return fail("Too many attempts. Please try again later.", 429);
    }
    const [{ ok: phoneOk }] = await sql<{ ok: boolean }[]>`select api.rate_limit_hit(${`optin:phone:${phone}`}, 86400, 4) as ok`;
    if (!phoneOk) return fail("This number was updated recently. Please try again tomorrow.", 429);

    const payload = {
      phone,
      name: text(body.name, 80),
      subscribe: body.subscribe !== false,
      source: "website_prompt",
      consent_text: OPTIN_CONSENT_TEXT,
      page: "/",
    };
    // sql.json: a real jsonb object (see the note in api/orders/route.ts)
    const [{ result }] = await sql<{ result: { status: string } }[]>`select api.whatsapp_opt_in_v1(${sql.json(payload)}) as result`;
    return NextResponse.json({ status: result.status }, { headers: NO_STORE });
  } catch (err) {
    const known = databaseErrorInfo(err);
    if (known) return fail(known.message, known.code === "NOT_BACKEND" ? 503 : 422, { code: known.code });
    await opsAlert("optin_failed", { error: err instanceof Error ? err.message : String(err) });
    return fail("Couldn't save that right now. Please try again.", 500);
  }
}
