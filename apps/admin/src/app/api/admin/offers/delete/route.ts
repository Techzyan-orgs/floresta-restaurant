import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/schemas";

const Input = z.strictObject({ id: Uuid });

/** Deletes an offer (managers and owners). Past orders keep their discount. */
export const POST = adminPost({ role: "manager", input: Input }, async ({ db, input }) => {
  must(await db.from("special_offers").delete().eq("cafe_id", cafeId()).eq("id", input.id), "delete offer");
  return { ok: true };
});
