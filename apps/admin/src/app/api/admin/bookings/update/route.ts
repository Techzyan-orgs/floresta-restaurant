import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { AdminError, must } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/schemas";

const Input = z
  .strictObject({
    id: Uuid,
    status: z.enum(["requested", "confirmed", "declined", "cancelled", "arrived", "no_show"]).optional(),
    staff_note: z.string().max(300).nullable().optional(),
  })
  .refine((v) => v.status !== undefined || v.staff_note !== undefined, "Nothing to change.");

/** A booking's status or staff note (staff of the outlet; the database allows only the valid steps). */
export const POST = adminPost({ input: Input }, async ({ db, input }) => {
  const { id, ...patch } = input;
  const rows = must(await db.from("reservations").update(patch).eq("cafe_id", cafeId()).eq("id", id).select("id"), "booking");
  if (!rows?.length) throw new AdminError(404, "Booking not found.", "NOT_FOUND");
  return { ok: true };
});
