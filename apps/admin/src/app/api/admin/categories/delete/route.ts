import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { CategoryId } from "@/lib/server/schemas";

const Input = z.strictObject({ id: CategoryId });

/** Deletes an empty category (managers and owners; the database refuses one that still has dishes). */
export const POST = adminPost({ role: "manager", input: Input }, async ({ db, input }) => {
  must(await db.from("menu_categories").delete().eq("cafe_id", cafeId()).eq("id", input.id), "delete category");
  return { ok: true };
});
