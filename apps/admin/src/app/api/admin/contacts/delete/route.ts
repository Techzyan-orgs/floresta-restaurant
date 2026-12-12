import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({ id: Uuid });

/** Deletes a WhatsApp opt-in record permanently (managers and owners). Orders and bookings stay. */
export const POST = adminPost({ role: "manager", input: Input }, async ({ db, input }) => {
  must(await db.from("whatsapp_optins").delete().eq("cafe_id", cafeId()).eq("id", input.id), "delete opt-in");
  return { ok: true };
});
