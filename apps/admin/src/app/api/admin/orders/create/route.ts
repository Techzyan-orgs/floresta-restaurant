import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { ItemId, OptionalText, VariantId } from "@/lib/server/schemas";

const Input = z.strictObject({
  idempotency_key: z.string().regex(/^[A-Za-z0-9_.:-]{8,100}$/),
  customer: z.strictObject({ name: z.string().max(200), phone: z.string().max(20) }),
  order_type: z.enum(["dine-in", "takeaway", "delivery"]),
  table: OptionalText(100),
  delivery_address: OptionalText(400),
  notes: OptionalText(600),
  status: z.enum(["pending", "confirmed"]),
  paid: z.boolean(),
  payment_mode: z.enum(["cash", "upi", "card"]),
  discount_type: z.enum(["none", "flat", "percentage"]),
  discount_value: z.number().min(0).max(1_000_000).nullable(),
  discount_reason: OptionalText(200),
  /** A running offer (database 1.24.0 checks it and works out the discount) */
  offer_id: z.uuid().optional(),
  extra_charges: z
    .array(z.strictObject({ type: z.enum(["delivery", "packaging", "service", "other"]), label: z.string().max(60).optional(), amount: z.number().min(0).max(100_000) }))
    .max(5),
  gst: z.boolean(),
  lines: z.array(z.strictObject({ item_id: ItemId, variant_id: VariantId.nullable(), quantity: z.number().int().min(1).max(50) })).min(1).max(50),
});

/**
 * Counter / phone / table order. The outlet is the portal's outlet (decided here, not by
 * the browser). api.create_staff_order_v1 prices every line from the menu, applies the
 * discount rules for the member's role, and is idempotent on the key.
 */
export const POST = adminPost({ input: Input }, async ({ db, input, branch }) => {
  const b = await branch();
  return must(await db.schema("api").rpc("create_staff_order_v1", { p_cafe_id: cafeId(), p: { ...input, branch_id: b.id } }), "counter order");
});
