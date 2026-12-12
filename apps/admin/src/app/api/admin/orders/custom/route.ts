import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { OptionalText } from "@/lib/server/schemas";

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
      })
    )
    .min(1)
    .max(50),
  notes: OptionalText(600),
  status: z.enum(["pending", "confirmed", "completed"]),
  payment_mode: z.enum(["cash", "upi", "card"]),
  amount_paid: z.number().min(0).max(10_000_000),
});

/**
 * Custom order (guest house, events, catering, anything): free category, fields and
 * lines with their own prices and GST rates. Managers and owners only, because the
 * prices are typed in; api.create_custom_order_v1 checks the role again.
 */
export const POST = adminPost({ input: Input, role: "manager" }, async ({ db, input, branch }) => {
  const b = await branch();
  return must(await db.schema("api").rpc("create_custom_order_v1", { p_cafe_id: cafeId(), p: { ...input, branch_id: b.id } }), "custom order");
});
