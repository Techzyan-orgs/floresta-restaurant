import { z } from "zod";
import { PHOTO_URL } from "@/lib/admin/photoUrl";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { CategoryId } from "@/lib/server/schemas";

const Input = z.strictObject({
  isNew: z.boolean(),
  id: CategoryId,
  sortOrder: z.number().int().min(0).max(1_000_000),
  row: z.strictObject({
    name: z.string().trim().min(2, "Enter a category name.").max(80),
    description: z.string().max(200).nullable(),
    group_name: z.string().max(60).nullable(),
    is_active: z.boolean(),
    image_url: z
      .string()
      .max(500)
      .refine((u) => PHOTO_URL.test(u), "Photo must be uploaded here or be a site path like /images/categories/dal.webp.")
      .nullable(),
  }),
});

/** Adds or edits a menu category (managers and owners). */
export const POST = adminPost({ role: "manager", input: Input }, async ({ db, input }) => {
  const row = { ...input.row, updated_at: new Date().toISOString() };
  must(
    input.isNew
      ? await db.from("menu_categories").insert({ ...row, id: input.id, cafe_id: cafeId(), sort_order: input.sortOrder })
      : await db.from("menu_categories").update(row).eq("cafe_id", cafeId()).eq("id", input.id),
    "save category"
  );
  return { ok: true };
});
