import { after, NextResponse, type NextRequest } from "next/server";
import { site } from "@shared/config/site";
import { databaseErrorInfo, getDb } from "@shared/lib/server/db";
import { notifyCafeOfOrder, opsAlert } from "@shared/lib/server/notify";
import { clientIp, indianMobile, isCrossSite, readJsonObject, verifyTurnstile } from "@shared/lib/server/security";
import { validateOrderInput } from "@/lib/orderInput";

const NO_STORE = { "Cache-Control": "no-store" };

const fail = (error: string, status: number, extra?: Record<string, unknown>) =>
  NextResponse.json({ error, ...extra }, { status, headers: NO_STORE });

interface PlacedOrder {
  order_id: string;
  order_ref: string;
  order_number: number;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  status: string;
  replay: boolean;
}

/**
 * PUBLIC checkout. This route validates the request's shape, applies the bot
 * check and abuse limits, and forwards ids + quantities to api.place_order_v1,
 * which prices, validates and stores the order in one transaction (ADR-001 §4.6).
 *
 * Order of checks: bot check first, so a script can't burn a real customer's
 * per-phone allowance; then the rate limits; then the database.
 */
export async function POST(req: NextRequest) {
  if (isCrossSite(req)) return fail("Cross-site request blocked.", 403);

  const sql = getDb();
  if (!sql) return fail("Online ordering is not available yet. Please call or WhatsApp us.", 503, { code: "UNAVAILABLE" });

  const read = await readJsonObject(req, 20_000);
  if ("status" in read) return fail(read.error, read.status);
  const body = read.body;

  const ip = clientIp(req);
  const bot = await verifyTurnstile(body.turnstileToken, ip, "checkout");
  if (bot === "unconfigured") return fail("Online ordering is paused right now. Please send your order on WhatsApp.", 503, { code: "UNAVAILABLE" });
  if (bot === "failed") return fail("Please complete the security check and try again.", 403, { requiresTurnstile: true });

  const customer = (body.customer && typeof body.customer === "object" ? body.customer : {}) as Record<string, unknown>;
  const phone = indianMobile(customer.phone);
  const input = validateOrderInput(
    {
      name: customer.name,
      phone,
      orderType: body.orderType,
      address: body.deliveryAddress,
      pincode: body.deliveryPincode,
      lines: body.lines,
      paymentMode: body.paymentMode,
      coupon: body.couponCode,
      notes: body.notes,
    },
    site.ordering.deliveryPincodes
  );
  if (!input.ok) return fail(input.error, 400, { code: input.code });

  try {
    // Abuse limits (namespaced per cafe inside the database)
    if (ip) {
      const [{ ok: ipOk }] = await sql<{ ok: boolean }[]>`select api.rate_limit_hit(${`orders:ip:${ip}`}, 60, 10) as ok`;
      if (!ipOk) return fail("Too many order attempts. Please wait a minute and try again.", 429);
    }
    const [{ ok: phoneOk }] = await sql<{ ok: boolean }[]>`select api.rate_limit_hit(${`orders:phone:${phone}`}, 600, 5) as ok`;
    if (!phoneOk) return fail("Too many orders for this number. Please call the cafe.", 429);

    // Only the fields the database contract accepts; prices are never sent
    const payload = {
      branch_id: null,
      idempotency_key: typeof body.idempotencyKey === "string" && /^[A-Za-z0-9-]{8,100}$/.test(body.idempotencyKey) ? body.idempotencyKey : null,
      customer: { name: input.value.name, phone },
      order_type: input.value.orderType,
      delivery_address: input.value.address,
      notes: input.value.notes,
      payment_mode: input.value.paymentMode,
      coupon_code: input.value.coupon,
      lines: input.value.lines.map((l) => ({ item_id: l.itemId, variant_id: l.variantId, quantity: l.quantity })),
    };

    // sql.json sends a real jsonb object. JSON.stringify(...)::jsonb would be encoded again by the
    // driver into a jsonb *string*, so every field (customer.name first) would read as empty.
    // v2 (migration 0016) returns the stored figures, including GST when the owner has switched it on.
    // Called directly; only a database without it (undefined function) gets v1.
    let placed: { result: PlacedOrder }[];
    try {
      placed = await sql<{ result: PlacedOrder }[]>`select api.place_order_v2(${sql.json(payload)}) as result`;
    } catch (err) {
      if ((err as { code?: unknown } | null)?.code !== "42883") throw err;
      placed = await sql<{ result: PlacedOrder }[]>`select api.place_order_v1(${sql.json(payload)}) as result`;
    }
    const [{ result }] = placed;

    if (!result.replay) {
      after(() =>
        notifyCafeOfOrder({
          ref: result.order_ref,
          total: result.total,
          type: payload.order_type,
          customer: payload.customer.name,
          lines: payload.lines.length,
        })
      );
    }

    return NextResponse.json(
      {
        order: {
          id: result.order_id,
          ref: result.order_ref,
          subtotal: result.subtotal,
          discount: result.discount,
          tax: result.tax,
          total: result.total,
          status: result.status,
          replay: result.replay,
        },
      },
      { status: result.replay ? 200 : 201, headers: NO_STORE }
    );
  } catch (err) {
    const known = databaseErrorInfo(err);
    if (known) return fail(known.message, known.code === "NOT_BACKEND" ? 503 : 422, { code: known.code });
    await opsAlert("order_failed", { error: err instanceof Error ? err.message : String(err) });
    return fail("We couldn't place your order. Please try again or call us.", 500);
  }
}
