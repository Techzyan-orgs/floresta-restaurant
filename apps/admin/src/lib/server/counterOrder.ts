import "server-only";
import { z } from "zod";
import { ItemId, OptionalText, VariantId } from "@/lib/server/schemas";

/** The order itself: shared with "Edit order" (orders/update) and "New order" (orders/create) */
export const CounterOrderFields = {
  customer: z.strictObject({ name: z.string().max(200), phone: z.string().max(20) }),
  order_type: z.enum(["dine-in", "takeaway", "delivery"]),
  table: OptionalText(100),
  delivery_address: OptionalText(400),
  notes: OptionalText(600),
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
};
