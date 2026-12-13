import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { menuCategories, menuItems } from "@/lib/server/menu";
import { offerWindow } from "@shared/lib/offerSchedule";

/** A running offer the counter order can apply (database 1.24.0 works out the amount). */
export interface CounterOffer {
  id: string;
  title: string;
  discount_type: "percentage" | "flat";
  discount_value: number;
  max_discount: number | null;
  min_order_amount: number;
  coupon_code: string | null;
}

const OFFER_COLUMNS = "id, title, discount_type, discount_value, max_discount, min_order_amount, coupon_code, starts_at, ends_at, repeat_days, daily_from, daily_to";

/**
 * Counter order ("New order") menu: dishes with options and dish numbers, active
 * categories, this outlet's sold-out switches and prices, the tax setting, and the
 * staff discount limit, and the offers running right now (only with database 1.24.0, which
 * can apply them to a counter order). Prices here are only for the preview: the database prices
 * every order again.
 */
export const GET = adminGet({}, async ({ db, branch, member }) => {
  const id = cafeId();
  const b = await branch();
  const [items, cats, overrides, tax, limit, contract, offers] = await Promise.all([
    // Dishes come with their numbers (item_no) for quick search
    menuItems(db),
    menuCategories(db),
    db.from("branch_menu_overrides").select("item_id, is_available, price_override").eq("cafe_id", id).eq("branch_id", b.id),
    db.from("cafe_settings").select("tax_rate, prices_include_tax").eq("cafe_id", id).maybeSingle(),
    // The column comes from migration 0012; before it, staff simply get no discount option
    member.isManager ? Promise.resolve(null) : db.from("cafe_settings").select("staff_max_discount_pct").eq("cafe_id", id).maybeSingle(),
    db.schema("api").rpc("contract_info"),
    db
      .from("special_offers")
      .select(OFFER_COLUMNS)
      .eq("cafe_id", id)
      .eq("is_active", true)
      .neq("discount_type", "none")
      .gt("ends_at", new Date().toISOString())
      .order("starts_at")
      .order("ends_at")
      .limit(50),
  ]);
  const v = String((contract.data as { version?: string } | null)?.version ?? "0.0.0").split(".").map(Number);
  const canApplyOffers = v[0] > 1 || (v[0] === 1 && v[1] >= 24);
  const now = Date.now();
  const running: CounterOffer[] =
    canApplyOffers && !offers.error
      ? (offers.data ?? [])
          .filter((o) => {
            const w = offerWindow(
              { repeatDays: o.repeat_days ?? null, dailyFrom: o.daily_from ?? null, dailyTo: o.daily_to ?? null },
              Date.parse(o.starts_at),
              Date.parse(o.ends_at),
              now
            );
            return !!w?.open;
          })
          .map((o) => ({
            id: o.id,
            title: o.title,
            discount_type: o.discount_type as CounterOffer["discount_type"],
            discount_value: Number(o.discount_value) || 0,
            max_discount: o.max_discount === null ? null : Number(o.max_discount),
            min_order_amount: Number(o.min_order_amount) || 0,
            coupon_code: o.coupon_code ?? null,
          }))
      : [];
  return {
    items,
    categories: cats.filter((x) => x.is_active !== false),
    overrides: overrides.error ? [] : (overrides.data ?? []),
    tax: !tax.error && tax.data ? { rate: Number(tax.data.tax_rate) || 0, included: tax.data.prices_include_tax !== false } : { rate: 0, included: true },
    staffDiscLimit: limit && !limit.error && limit.data ? Number(limit.data.staff_max_discount_pct) || 0 : 0,
    offers: running,
  };
});
