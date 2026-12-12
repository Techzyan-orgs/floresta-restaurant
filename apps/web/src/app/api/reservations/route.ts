import { NextResponse, type NextRequest } from "next/server";
import { bookingOutsideHours, validateBookingWhen } from "@/lib/booking";
import { site } from "@shared/config/site";
import { databaseErrorInfo, getDb } from "@shared/lib/server/db";
import { opsAlert } from "@shared/lib/server/notify";
import { getStorefrontSettings } from "@/lib/server/storefront";
import { clientIp, indianMobile, isCrossSite, readJsonObject, text, verifyTurnstile } from "@shared/lib/server/security";

const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: string, status: number, extra?: Record<string, unknown>) =>
  NextResponse.json({ error, ...extra }, { status, headers: NO_STORE });

/**
 * PUBLIC: table & celebration booking requests. Saved through
 * api.create_reservation_v1 (migration 0010); staff see them under Admin → Bookings.
 * Body: { name, phone, guests, date: "YYYY-MM-DD", time: "HH:MM", occasion?, notes?, turnstileToken? }
 * Whether online booking is available is part of the cached storefront settings
 * (lib/server/storefront.ts), so there is no GET here.
 */
export async function POST(req: NextRequest) {
  if (isCrossSite(req)) return fail("Cross-site request blocked.", 403);
  const sql = getDb();
  if (!sql) return fail("Online booking isn't available right now.", 503, { code: "UNAVAILABLE" });

  const read = await readJsonObject(req, 4_000);
  if ("status" in read) return fail(read.error, read.status);
  const body = read.body;

  const ip = clientIp(req);
  const bot = await verifyTurnstile(body.turnstileToken, ip, "booking");
  if (bot === "unconfigured") return fail("Online booking is paused right now.", 503, { code: "UNAVAILABLE" });
  if (bot === "failed") return fail("Please complete the security check and try again.", 403, { requiresTurnstile: true });

  const name = text(body.name, 80);
  if (!name || name.length < 2) return fail("Please enter your name.", 400);
  const phone = indianMobile(body.phone);
  if (!phone) return fail("Please enter a valid 10-digit mobile number.", 400);
  const guests = Number(body.guests);
  if (!Number.isInteger(guests) || guests < 1 || guests > 60) return fail("Guests must be between 1 and 60. For bigger groups, please call us.", 400);
  const date = String(body.date ?? "");
  const time = String(body.time ?? "");
  const when = validateBookingWhen(date, time, new Date(), site.timezone);
  if (when) return fail(when, 400);
  const settings = await getStorefrontSettings();
  const outside = bookingOutsideHours(date, time, settings.hours, settings.closure);
  if (outside) return fail(outside, 400);

  try {
    if (ip) {
      const [{ ok: ipOk }] = await sql<{ ok: boolean }[]>`select api.rate_limit_hit(${`booking:ip:${ip}`}, 3600, 6) as ok`;
      if (!ipOk) return fail("Too many booking requests. Please try again later or call us.", 429);
    }
    const [{ ok: phoneOk }] = await sql<{ ok: boolean }[]>`select api.rate_limit_hit(${`booking:phone:${phone}`}, 86400, 5) as ok`;
    if (!phoneOk) return fail("We already have several requests from this number today. Please call us to change a booking.", 429);

    const payload = {
      name,
      phone,
      guests,
      date,
      time,
      occasion: text(body.occasion, 80),
      notes: text(body.notes, 500),
    };
    // sql.json: a real jsonb object (see the note in api/orders/route.ts)
    const [{ result }] = await sql<{ result: { booking_ref: string } }[]>`select api.create_reservation_v1(${sql.json(payload)}) as result`;
    return NextResponse.json({ bookingRef: result.booking_ref }, { headers: NO_STORE });
  } catch (err) {
    const known = databaseErrorInfo(err);
    if (known) return fail(known.message, known.code === "NOT_BACKEND" ? 503 : 422, { code: known.code === "NOT_BACKEND" ? "UNAVAILABLE" : known.code });
    if (err instanceof Error && /create_reservation_v1.*does not exist/i.test(err.message)) {
      return fail("Online booking isn't available right now.", 503, { code: "UNAVAILABLE" });
    }
    await opsAlert("booking_failed", { error: err instanceof Error ? err.message : String(err) });
    return fail("Couldn't send your booking right now. Please try again.", 500);
  }
}
