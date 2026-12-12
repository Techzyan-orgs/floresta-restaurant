import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { fetchAll } from "@/lib/server/fetchAll";
import { menuCategories, menuItems } from "@/lib/server/menu";

/**
 * Counter order ("New order") menu: dishes with options and dish numbers, active
 * categories, this outlet's sold-out switches and prices, the tax setting, and the
 * staff discount limit. Prices here are only for the preview: the database prices
 * every order again.
 */
export const GET = adminGet({}, async ({ db, branch, member }) => {
  const id = cafeId();
  const b = await branch();
  const [items, cats, overrides, tax, numbers, limit] = await Promise.all([
    menuItems(db),
    menuCategories(db),
    db.from("branch_menu_overrides").select("item_id, is_available, price_override").eq("cafe_id", id).eq("branch_id", b.id),
    db.from("cafe_settings").select("tax_rate, prices_include_tax").eq("cafe_id", id).maybeSingle(),
    // Dish numbers for quick search (migration 0014). Read on their own so the form still works before it.
    fetchAll<{ id: string; item_no: number }>((from, to) => db.from("menu_items").select("id, item_no").eq("cafe_id", id).is("deleted_at", null).order("id").range(from, to), 20_000, "dish numbers").catch(() => ({ rows: [] })),
    // The column comes from migration 0012; before it, staff simply get no discount option
    member.isManager ? Promise.resolve(null) : db.from("cafe_settings").select("staff_max_discount_pct").eq("cafe_id", id).maybeSingle(),
  ]);
  const no = new Map(numbers.rows.map((n) => [n.id, n.item_no]));
  return {
    items: items.map((it) => ({ ...it, item_no: no.get(it.id) })),
    categories: cats.filter((x) => x.is_active !== false),
    overrides: overrides.error ? [] : (overrides.data ?? []),
    tax: !tax.error && tax.data ? { rate: Number(tax.data.tax_rate) || 0, included: tax.data.prices_include_tax !== false } : { rate: 0, included: true },
    staffDiscLimit: limit && !limit.error && limit.data ? Number(limit.data.staff_max_discount_pct) || 0 : 0,
  };
});
