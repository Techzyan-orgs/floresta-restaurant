import { z } from "zod";
import { adminGet, adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { OptionalText, Uuid } from "@/lib/server/schemas";

export interface PaymentRow {
  id: string;
  amount: number;
  method: "cash" | "upi" | "card" | "online";
  note: string | null;
  recorded_by_name: string | null;
  voided_at: string | null;
  void_reason: string | null;
  created_at: string;
}

const List = z.strictObject({ orderId: Uuid });

/** Payments received against one order, oldest first (row-level security: members who may see the order). */
export const GET = adminGet({ input: List }, async ({ db, input }) => {
  const rows = must(
    await db
      .from("order_payments")
      .select("id, amount, method, note, recorded_by_name, voided_at, void_reason, created_at")
      .eq("cafe_id", cafeId())
      .eq("order_id", input.orderId)
      .order("created_at", { ascending: true }),
    "payments"
  );
  return { payments: (rows ?? []) as PaymentRow[] };
});

const RecordInput = z.strictObject({
  orderId: Uuid,
  amount: z.number().positive().max(10_000_000),
  method: z.enum(["cash", "upi", "card", "online"]),
  note: OptionalText(200),
  idempotency_key: z.string().regex(/^[A-Za-z0-9_.:-]{8,100}$/),
});

/** Records an amount received (staff). Never more than what is due; the order turns paid at the full amount. */
export const POST = adminPost({ input: RecordInput }, async ({ db, input }) => {
  const { orderId, ...p } = input;
  return must(await db.schema("api").rpc("record_payment_v1", { p_cafe_id: cafeId(), p_order_id: orderId, p }), "payment");
});
