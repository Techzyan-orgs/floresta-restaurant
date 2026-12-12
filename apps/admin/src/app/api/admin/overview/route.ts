import { ORDER_COLUMNS, istDayStart, type OfferRow, type OrderRow } from "@/lib/admin/types";
import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { must } from "@/lib/server/errors";
import { fetchAll } from "@/lib/server/fetchAll";

/** Overview page: today's orders, the latest six, the running offer, sold-out count at this outlet. */
export const GET = adminGet({}, async ({ db, branch }) => {
  const id = cafeId();
  const b = await branch();
  const nowIso = new Date().toISOString();
  const [today, recent, offer, items, overrides] = await Promise.all([
    db.from("orders").select(ORDER_COLUMNS).eq("cafe_id", id).eq("branch_id", b.id).gte("created_at", istDayStart(0).toISOString()).limit(1000),
    db.from("orders").select(ORDER_COLUMNS).eq("cafe_id", id).eq("branch_id", b.id).order("created_at", { ascending: false }).limit(6),
    db.from("special_offers").select("*").eq("cafe_id", id).eq("is_active", true).lte("starts_at", nowIso).gt("ends_at", nowIso).order("ends_at").limit(1),
    fetchAll<{ id: string; is_available: boolean }>((from, to) => db.from("menu_items").select("id, is_available").eq("cafe_id", id).is("deleted_at", null).order("id").range(from, to), 20_000, "dishes"),
    db.from("branch_menu_overrides").select("item_id, is_available").eq("cafe_id", id).eq("branch_id", b.id).not("is_available", "is", null),
  ]);
  // Sold out at this outlet: its own switch when set, otherwise the dish's
  const here = new Map(((must(overrides, "sold-out switches") ?? []) as { item_id: string; is_available: boolean }[]).map((o) => [o.item_id, o.is_available]));
  return {
    today: (must(today, "today's orders") ?? []) as unknown as OrderRow[],
    recent: (must(recent, "recent orders") ?? []) as unknown as OrderRow[],
    offer: ((must(offer, "offer") ?? [])[0] as OfferRow | undefined) ?? null,
    soldOut: items.rows.filter((i) => !(here.get(i.id) ?? i.is_available)).length,
    dishes: items.rows.length,
  };
});
