import { z } from "zod";
import { BRANCH_SETTINGS_COLUMNS } from "@shared/lib/branchSettings";
import { adminGet, adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { AdminError, must } from "@/lib/server/errors";
import { DateKey } from "@/lib/server/schemas";

/** The outlet's settings (hours, status, closure notice, services, UPI ID). */
export const GET = adminGet({ allowLocked: true }, async ({ db, branch }) => {
  const b = await branch();
  const row = must(await db.from("branch_settings").select(BRANCH_SETTINGS_COLUMNS).eq("cafe_id", cafeId()).eq("branch_id", b.id).maybeSingle(), "outlet settings");
  return { branchSettings: row };
});

const Time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const Day = z.strictObject({ open: Time, close: Time }).nullable();
const Input = z.strictObject({
  timings: z.strictObject({ mon: Day, tue: Day, wed: Day, thu: Day, fri: Day, sat: Day, sun: Day }),
  manual_status: z.enum(["auto", "open", "closed"]),
  manual_status_note: z.string().max(120).nullable(),
  closure_notice: z.strictObject({
    is_active: z.boolean(),
    title: z.string().max(80).optional(),
    message: z.string().max(300).optional(),
    reopen_text: z.string().max(60).optional(),
    starts_on: DateKey.optional(),
    ends_on: DateKey.optional(),
  }),
  accepts_delivery: z.boolean(),
  accepts_takeaway: z.boolean(),
  accepts_dine_in: z.boolean(),
  min_order_amount: z.number().min(0).max(100_000),
  /** Owners only (the database refuses anyone else); left out by managers */
  upi_vpa: z.string().regex(/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/, "The UPI ID looks wrong (example: floresta@okaxis).").nullable().optional(),
});

/** Saves the outlet's settings (managers and owners; the UPI ID only by an owner, enforced by the database). */
export const POST = adminPost({ role: "manager", input: Input }, async ({ db, input, branch }) => {
  const b = await branch();
  const rows = must(
    await db.from("branch_settings").update({ ...input, updated_at: new Date().toISOString() }).eq("cafe_id", cafeId()).eq("branch_id", b.id).select("branch_id"),
    "outlet settings"
  );
  if (!rows?.length) throw new AdminError(403, "You don't have permission to change this outlet's settings.", "FORBIDDEN");
  return { ok: true };
});
