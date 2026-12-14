import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { AdminError, must } from "@/lib/server/errors";
import { Iso, OptionalText } from "@/lib/server/schemas";

const Input = z.strictObject({
  idempotency_key: z.string().regex(/^[A-Za-z0-9_.:-]{8,100}$/),
  category: z.string().trim().min(2).max(40),
  customer: z.strictObject({ name: z.string().max(200), phone: z.string().max(20) }),
  fields: z.array(z.strictObject({ label: z.string().max(60), value: z.string().max(300) })).max(20),
  lines: z
    .array(
      z.strictObject({
        description: z.string().trim().min(1).max(120),
        quantity: z.number().int().min(1).max(9999),
        unit_price: z.number().min(0).max(1_000_000),
        gst_rate: z.union([z.literal(0), z.literal(5), z.literal(12), z.literal(18), z.literal(28)]),
        /** SAC / HSN code (migration 0025; ignored by older databases) */
        sac: z.string().regex(/^[0-9]{4,8}$/).optional(),
      })
    )
    .min(1)
    .max(50),
  notes: OptionalText(600),
  /** Additional details printed on the bill (database 1.25.0) */
  details: z.string().max(1000).optional(),
  status: z.enum(["pending", "confirmed", "completed"]),
  payment_mode: z.enum(["cash", "upi", "card"]),
  amount_paid: z.number().min(0).max(10_000_000),
  bill_type: z.enum(["restaurant", "room", "other"]).optional(),
  buyer: z.strictObject({ name: z.string().max(200), gstin: z.string().max(20), address: z.string().max(300) }).optional(),
  /** When the order actually happened, for one entered later (database 1.27.0; managers and owners) */
  ordered_at: Iso.optional(),
});

/**
 * Custom order (guest house, events, catering, anything): free category, fields and
 * lines with their own prices and GST rates. Any member of the outlet (migration 0026;
 * before it the database allows managers and owners only). Each order keeps who made it.
 */
export const POST = adminPost({ input: Input }, async ({ db, input, branch }) => {
  const b = await branch();
  // An older database would drop the details without a word: say so instead
  if (input.details?.trim()) {
    const { data } = await db.schema("api").rpc("contract_info");
    const v = String((data as { version?: string } | null)?.version ?? "0.0.0").split(".").map(Number);
    if (!(v[0] > 1 || (v[0] === 1 && v[1] >= 25)))
      throw new AdminError(409, "Additional details need a database update (migration 0030). Ask the owner to run it, or clear the field.", "DB_UPDATE_NEEDED");
  }
  const fn = input.ordered_at ? "create_custom_order_v2" : "create_custom_order_v1";
  return must(await db.schema("api").rpc(fn, { p_cafe_id: cafeId(), p: { ...input, branch_id: b.id } }), "custom order");
});
