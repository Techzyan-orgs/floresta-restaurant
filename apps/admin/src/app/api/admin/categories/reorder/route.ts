import { z } from "zod";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { CategoryId } from "@/lib/server/schemas";

const Input = z.strictObject({
  changes: z.array(z.strictObject({ id: CategoryId, sort_order: z.number().int().min(0).max(1_000_000) })).min(1).max(200),
});

/** New positions of the categories that moved (managers and owners). */
export const POST = adminPost({ role: "manager", input: Input }, async ({ db, input }) => {
  const results = await Promise.all(input.changes.map((c) => db.from("menu_categories").update({ sort_order: c.sort_order }).eq("cafe_id", cafeId()).eq("id", c.id)));
  for (const r of results) must(r, "reorder categories");
  return { ok: true };
});
