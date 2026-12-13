import { z } from "zod";
import { PHOTO_URL } from "@/lib/admin/photoUrl";
import { adminPost } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { AdminError, fromDbError } from "@/lib/server/errors";
import { tryRpc } from "@/lib/server/rpc";
import { CategoryId, ItemId, VariantId } from "@/lib/server/schemas";

const Price = z.number().min(0).max(99_999.99);
const Input = z.strictObject({
  isNew: z.boolean(),
  id: ItemId,
  row: z.strictObject({
    category_id: CategoryId,
    name: z.string().trim().min(2, "Enter the dish name.").max(120),
    description: z.string().max(400).nullable(),
    portion: z.string().max(40).nullable(),
    diet: z.enum(["veg", "nonveg"]),
    price: Price,
    is_bestseller: z.boolean(),
    is_chefs_pick: z.boolean(),
    is_spicy: z.boolean(),
    is_new: z.boolean(),
    image_url: z
      .string()
      .max(500)
      .refine((u) => PHOTO_URL.test(u) && !u.startsWith("/images/gallery/"), "Upload the dish photo here (or paste the link of one uploaded before).")
      .nullable(),
    tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(12),
  }),
  /** New dishes only: whether it starts available, and where it goes in its category */
  available: z.boolean(),
  sortOrder: z.number().int().min(0).max(1_000_000),
  /** Existing dishes: this outlet's sold-out switch changed in the form */
  setAvailable: z.boolean().nullable(),
  variants: z
    .array(
      z.strictObject({
        id: VariantId,
        label: z.string().trim().min(1, "Every option needs a name (e.g. Chicken).").max(40),
        price: Price,
        diet: z.enum(["veg", "nonveg"]).nullable(),
        is_available: z.boolean(),
        sort_order: z.number().int().min(0).max(100_000),
      })
    )
    .max(40),
});

/**
 * Saves a dish and its options in ONE database transaction (api.save_menu_item_v1, run
 * with the member's rights): either everything is saved or nothing is. With an older
 * database, the separate steps as before, in an order where a failure part-way never
 * leaves a dish without options: the dish must exist before
 * its options, options are written before dropped ones are deleted (so a failure part-way
 * never leaves a dish without options). Managers and owners; the database allows price
 * changes, new dishes / options and removing options for owners only.
 */
export const POST = adminPost({ role: "manager", input: Input }, async ({ db, input, branch }) => {
  const id = cafeId();
  const { row, variants } = input;
  if (new Set(variants.map((v) => v.id)).size !== variants.length) throw new AdminError(400, "Two options have the same name.", "DUPLICATE_OPTION");
  // The outlet is needed only for the sold-out switch of an existing dish
  const outlet = !input.isNew && input.setAvailable !== null ? (await branch()).id : null;
  const one = await tryRpc(db, "save_menu_item_v1", {
    p_cafe_id: id,
    p_branch_id: outlet,
    p: { isNew: input.isNew, id: input.id, row, available: input.available, sortOrder: input.sortOrder, setAvailable: input.setAvailable, variants },
  });
  if (one.ok) return { ok: true };

  let step = "";
  const fail = (err: unknown): never => {
    const e = fromDbError(err, `menu save (${step})`);
    throw new AdminError(e.status, `${e.message}${step && step !== "dish" ? ` (while saving ${step}; reopen the dish to check it)` : ""}`, e.code);
  };
  const now = new Date().toISOString();

  if (input.isNew) {
    step = "dish";
    const res = await db.from("menu_items").insert({ ...row, updated_at: now, is_available: input.available, id: input.id, cafe_id: id, sort_order: input.sortOrder });
    if (res.error) fail(res.error);
  }
  if (variants.length) {
    step = "options";
    const up = await db
      .from("menu_item_variants")
      .upsert(variants.map((v) => ({ ...v, cafe_id: id, item_id: input.id })), { onConflict: "cafe_id,item_id,id" });
    if (up.error) fail(up.error);
  }
  step = "removed options";
  const del = db.from("menu_item_variants").delete().eq("cafe_id", id).eq("item_id", input.id);
  const delRes = variants.length ? await del.not("id", "in", `(${variants.map((v) => v.id).join(",")})`) : await del;
  if (delRes.error) fail(delRes.error);
  if (!input.isNew) {
    step = "dish";
    const res = await db.from("menu_items").update({ ...row, updated_at: now }).eq("cafe_id", id).eq("id", input.id);
    if (res.error) fail(res.error);
    // "Available" in the form is this outlet's switch, like the toggle in the list
    if (input.setAvailable !== null) {
      step = "availability";
      const b = await branch();
      const av = await db.schema("api").rpc("set_item_availability_v2", { p_cafe_id: id, p_branch_id: b.id, p_item_id: input.id, p_available: input.setAvailable });
      if (av.error) fail(av.error);
    }
  }
  return { ok: true };
});
