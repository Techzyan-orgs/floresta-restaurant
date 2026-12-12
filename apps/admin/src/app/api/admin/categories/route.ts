import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { fetchAll } from "@/lib/server/fetchAll";

/** Categories page: every category (in order) and how many dishes each has. */
export const GET = adminGet({}, async ({ db }) => {
  const id = cafeId();
  const [cats, items] = await Promise.all([
    db.from("menu_categories").select("id, name, description, group_name, sort_order, is_active, image_url").eq("cafe_id", id).order("sort_order").order("name"),
    fetchAll<{ category_id: string }>((from, to) => db.from("menu_items").select("category_id, id").eq("cafe_id", id).is("deleted_at", null).order("id").range(from, to), 20_000, "dish counts"),
  ]);
  const counts: Record<string, number> = {};
  for (const i of items.rows) counts[i.category_id] = (counts[i.category_id] ?? 0) + 1;
  return { categories: must(cats, "categories") ?? [], counts };
});
