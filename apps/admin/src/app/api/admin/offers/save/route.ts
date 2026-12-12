import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { AdminError, fromDbError } from "@/lib/server/errors";
import { Iso, Uuid } from "@/lib/server/schemas";

const Time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/);
const Money = z.number().min(0).max(1_000_000);
const Input = z.strictObject({
  id: Uuid.nullable(),
  row: z.strictObject({
    title: z.string().trim().min(3, "Give the offer a title.").max(100),
    tagline: z.string().max(60).nullable(),
    description: z.string().max(400),
    discount_type: z.enum(["percentage", "flat", "none"]),
    discount_value: Money,
    max_discount: Money.nullable(),
    coupon_code: z.string().regex(/^[A-Z0-9]{3,32}$/, "Coupon codes use 3–32 letters or numbers, no spaces.").nullable(),
    min_order_amount: Money,
    starts_at: Iso,
    ends_at: Iso,
    is_active: z.boolean(),
    cta_text: z.string().min(1).max(30),
    // Only in-page anchors or same-site paths (never javascript: or external)
    cta_href: z.string().max(200).regex(/^(#[a-z0-9-]+|\/[a-z0-9/#?=&-]*)$/i, "Button link must be a section like #menu or a page path like /."),
    repeat_days: z.array(z.number().int().min(1).max(7)).min(1).max(7).nullable().optional(),
    daily_from: Time.nullable().optional(),
    daily_to: Time.nullable().optional(),
  }),
});

/** Creates or edits a special offer (managers and owners; the database checks dates, values and the schedule again). */
export const POST = adminPost({ role: "manager", input: Input }, async ({ db, input }) => {
  const row = { ...input.row, updated_at: new Date().toISOString() };
  if (row.ends_at <= row.starts_at) throw new AdminError(400, "The offer must end after it starts.", "BAD_DATES");
  const res = input.id
    ? await db.from("special_offers").update(row).eq("cafe_id", cafeId()).eq("id", input.id).select("id")
    : await db.from("special_offers").insert({ ...row, cafe_id: cafeId() }).select("id");
  if (res.error) {
    if (/repeat_days|daily_from|daily_to/.test(res.error.message)) {
      throw new AdminError(400, "Repeating offers need migration 20261209000018_repeating_offers.sql. Run it in Supabase, then save again.", "MIGRATION_NEEDED");
    }
    throw fromDbError(res.error, "save offer");
  }
  if (input.id && !res.data?.length) throw new AdminError(404, "Offer not found.", "NOT_FOUND");
  return { ok: true };
});
