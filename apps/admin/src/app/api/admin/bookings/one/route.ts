import { z } from "zod";
import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({ id: Uuid });

/** One booking (the new-booking notification). Row-level security decides whether this member may see it. */
export const GET = adminGet({ input: Input }, async ({ db, input }) => {
  const booking = must(await db.from("reservations").select("id, booking_ref, name, guests").eq("cafe_id", cafeId()).eq("id", input.id).maybeSingle(), "booking");
  return { booking };
});
