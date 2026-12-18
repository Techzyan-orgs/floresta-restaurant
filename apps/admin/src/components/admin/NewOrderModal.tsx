"use client";

import { Bike, Check, Minus, Plus, Search, ShoppingBag, Store, Trash2, UtensilsCrossed } from "lucide-react";
import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { Loading, Notice, Spinner, errorText, inputClass, useLoader } from "@/components/admin/ui";
import { DietMark } from "@shared/components/ui/DietMark";
import { Modal } from "@shared/components/ui/Modal";
import type { CategoryRow, MenuItemRow, OrderRow, VariantRow } from "@/lib/admin/types";
import { cn, formatINR } from "@shared/lib/format";
import { ApiError, apiGet, apiPost } from "@/lib/api";
import type { CounterOffer } from "@/app/api/admin/pos-menu/route";
import { CHARGE_TYPES, MAX_CHARGE_AMOUNT, MAX_CHARGES, counterTotals, type ChargeType } from "@/lib/admin/billing";
import { BackdateField, backdateValue, noBackdate } from "@/components/admin/BackdateField";
import { useT } from "@/lib/i18n/I18nProvider";
import type { Translator } from "@/lib/i18n/translate";
import type { MessageKey } from "@/lib/i18n/en";

/**
 * Spicy Garden's ManualOrderModal (admin "New order"): staff take a counter,
 * phone or table order. Left: the menu (search, categories, options). Right:
 * the ticket, customer, service type, payment and (managers) a discount.
 * Prices shown here are a preview: api.create_staff_order_v1 prices every line
 * from the menu again (migration 0008).
 *
 * With `edit` the same form changes an existing counter order until its bill is
 * generated (api.update_staff_order_v1, database 1.27.0).
 */

type OrderType = OrderRow["order_type"];
type PayMode = "cash" | "upi" | "card";

interface Line {
  key: string;
  itemId: string;
  variantId?: string;
  name: string;
  variantLabel?: string;
  diet: "veg" | "nonveg";
  unitPrice: number;
  quantity: number;
}

interface Override {
  item_id: string;
  is_available: boolean | null;
  price_override: number | null;
}

const TYPES: { id: OrderType; label: MessageKey; icon: typeof Store }[] = [
  { id: "dine-in", label: "orderType.dine-in", icon: UtensilsCrossed },
  { id: "takeaway", label: "orderType.takeaway", icon: ShoppingBag },
  { id: "delivery", label: "orderType.delivery", icon: Bike },
];

const PAY_MODES: { id: PayMode; label: MessageKey }[] = [
  { id: "cash", label: "payMode.cash" },
  { id: "upi", label: "payMode.upi" },
  { id: "card", label: "payMode.card" },
];

/** The same amount the database works out for an offer (percentage capped by max_discount, or flat). */
export function counterOfferDiscount(o: CounterOffer, subtotal: number): number {
  let d = o.discount_type === "percentage" ? Math.round(subtotal * o.discount_value) / 100 : o.discount_value;
  if (o.max_discount !== null) d = Math.min(d, o.max_discount);
  return Math.max(0, Math.min(d, subtotal));
}

const offerLabel = (t: Translator, o: CounterOffer) =>
  [
    o.title,
    o.discount_type === "percentage"
      ? t("no.percentOff", { value: o.discount_value }) + (o.max_discount !== null ? t("no.upTo", { amount: formatINR(o.max_discount) }) : "")
      : t("no.amountOff", { amount: formatINR(o.discount_value) }),
    o.min_order_amount > 0 ? t("no.min", { amount: formatINR(o.min_order_amount) }) : null,
    o.coupon_code ? t("no.code", { code: o.coupon_code }) : null,
  ]
    .filter(Boolean)
    .join(" · ");

const newKey = () => `staff_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

/** An order that may be changed in "Edit order": a counter order without a bill yet */
export function canEditOrder(o: OrderRow): boolean {
  return (
    o.source === "pos" &&
    o.order_type !== "custom" &&
    !o.attributes?.invoice_no &&
    o.status !== "cancelled" &&
    o.payment_status !== "refunded" &&
    (o.order_items ?? []).length > 0 &&
    (o.order_items ?? []).every((i) => !!i.item_id)
  );
}

/**
 * What "Edit order" shows and saves. Two copies of an order that agree here differ only
 * in what the edit leaves alone (its status, payments received), so an edit opened on
 * the older copy may be saved over the newer one.
 */
function editableContent(o: OrderRow): string {
  const a = o.attributes ?? {};
  return JSON.stringify([
    o.order_type, o.customer_name, o.customer_phone, o.delivery_address, o.notes, o.payment_mode,
    o.offer_id ?? null, Number(o.subtotal), Number(o.discount_amount), Number(o.total),
    a.table ?? null, a.discount_type ?? null, a.discount_value ?? null, a.discount_reason ?? null,
    a.extra_charges ?? null, a.gst ?? null, a.invoice_no ?? null,
    (o.order_items ?? []).map((i) => [i.item_id ?? null, i.variant_id ?? null, i.quantity]),
  ]);
}

/**
 * The order an open edit window saves against. When someone else only moved the order
 * along (e.g. "Start preparing") or took a payment, the edit carries on with the newer
 * version; when they changed the dishes or the bill, the old version stays and the
 * database refuses the save, so nobody's change is lost.
 */
export function editTarget(opened: OrderRow, latest: OrderRow | undefined): OrderRow {
  if (!latest || latest.version == null || latest.version === opened.version) return opened;
  return editableContent(latest) === editableContent(opened) ? { ...opened, version: latest.version } : opened;
}

export function NewOrderModal({
  open,
  onClose,
  onCreated,
  onOrderChanged,
  edit,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (ref: string, edited?: boolean) => void;
  /** An edit was refused because the order changed meanwhile: load the latest orders */
  onOrderChanged?: () => void;
  /** Edit this order instead of making a new one */
  edit?: OrderRow | null;
}) {
  return (
    <Modal open={open} onClose={onClose} labelledBy="new-order-title" size="2xl" flush>
      {open && <NewOrderForm key={edit?.id ?? "new"} onClose={onClose} onCreated={onCreated} onOrderChanged={onOrderChanged} edit={edit ?? null} />}
    </Modal>
  );
}

const realPhone = (p: string | null | undefined) => (p && !/^0+$/.test(p) ? p : "");

function NewOrderForm({ onClose, onCreated, onOrderChanged, edit }: { onClose: () => void; onCreated: (ref: string, edited?: boolean) => void; onOrderChanged?: () => void; edit: OrderRow | null }) {
  const { isManager, branch, billing } = useAdmin();
  const t = useT();
  const chargeLabel = (type: ChargeType) => t.dyn(`charge.${type}`, CHARGE_TYPES.find((c) => c.value === type)?.label ?? type);
  const ea = edit?.attributes ?? {};

  // Menu
  const [items, setItems] = useState<MenuItemRow[] | null>(null);
  const [cats, setCats] = useState<CategoryRow[]>([]);
  const [overrides, setOverrides] = useState<Map<string, Override>>(new Map());
  const [tax, setTax] = useState<{ rate: number; included: boolean }>({ rate: 0, included: true });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");

  // Ticket
  const [lines, setLines] = useState<Line[]>(() =>
    (edit?.order_items ?? []).map((i) => ({
      key: i.variant_id ? `${i.item_id}:${i.variant_id}` : String(i.item_id),
      itemId: String(i.item_id),
      variantId: i.variant_id ?? undefined,
      name: i.item_name,
      variantLabel: i.variant_label ?? undefined,
      diet: i.diet === "nonveg" ? "nonveg" : "veg",
      unitPrice: Number(i.unit_price),
      quantity: i.quantity,
    }))
  );
  const [type, setType] = useState<OrderType>(edit && edit.order_type !== "custom" ? edit.order_type : "dine-in");
  const [table, setTable] = useState(ea.table ?? "");
  const [name, setName] = useState(edit?.customer_name ?? "");
  const [phone, setPhone] = useState(realPhone(edit?.customer_phone));
  const [address, setAddress] = useState(edit?.delivery_address ?? "");
  const [notes, setNotes] = useState(edit?.notes ?? "");
  const [confirmed, setConfirmed] = useState(true);
  const [paid, setPaid] = useState(false);
  const [payMode, setPayMode] = useState<PayMode>(edit && edit.payment_mode !== "online" ? edit.payment_mode : "cash");
  const [discType, setDiscType] = useState<"none" | "flat" | "percentage">(edit?.offer_id ? "none" : (ea.discount_type ?? "none"));
  const [discValue, setDiscValue] = useState(ea.discount_value != null && !edit?.offer_id ? String(ea.discount_value) : "");
  const [discReason, setDiscReason] = useState(!edit?.offer_id ? (ea.discount_reason ?? "") : "");
  // Offers running now (database 1.24.0). undefined = not chosen yet: the running offer is preselected
  // (an edited order keeps the offer it was made with, or none)
  const [offers, setOffers] = useState<CounterOffer[]>([]);
  const [offerChoice, setOfferChoice] = useState<string | null | undefined>(edit ? (edit.offer_id ?? null) : undefined);
  // Entered later: the time the order was actually taken (managers and owners, database 1.27.0)
  const [backdate, setBackdate] = useState(noBackdate);
  const canBackdate = !edit && isManager && !!billing.orderEdits;
  // Most a staff member may give (% of the bill), set by the owner on the Staff page. 0 = managers only.
  const [staffDiscLimit, setStaffDiscLimit] = useState(0);
  // Extra charges (delivery, packaging, …) and optional GST (CGST 2.5% + SGST 2.5%)
  const [charges, setCharges] = useState<{ id: number; type: ChargeType; label: string; amount: string }[]>(() =>
    (ea.extra_charges ?? []).map((c, i) => ({ id: -(i + 1), type: c.type as ChargeType, label: c.type === "other" ? (c.label ?? "") : "", amount: String(c.amount) }))
  );
  const chargeId = useRef(0);
  const [gst, setGst] = useState(!!ea.gst);
  // From database 1.26.0 GST needs the outlet's GSTIN
  // (not known to be missing: when it couldn't be read, the database still checks it)
  const noGstin = !!billing.gstinRequired && !billing.outletGstin && !billing.gstinUnknown;
  const gstAllowed = !noGstin;

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idemKey = useRef(newKey());

  const load = useCallback(async () => {
    try {
      const m = await apiGet<{
        items: MenuItemRow[];
        categories: CategoryRow[];
        overrides: Override[];
        tax: { rate: number; included: boolean };
        staffDiscLimit: number;
        offers?: CounterOffer[];
      }>("pos-menu");
      setItems(m.items);
      setCats(m.categories);
      // Overrides and tax are only for the preview; the database applies them anyway
      setOverrides(new Map(m.overrides.map((r) => [r.item_id, r])));
      setTax(m.tax);
      setStaffDiscLimit(m.staffDiscLimit);
      // The offer an edited order was made with stays choosable even if it has ended
      // (the preview then uses its earlier discount; the database works it out again)
      const running = m.offers ?? [];
      if (edit?.offer_id && !running.some((o) => o.id === edit.offer_id)) {
        running.push({
          id: edit.offer_id,
          title: ea.offer_title ?? "Offer",
          discount_type: "flat",
          discount_value: Number(edit.discount_amount),
          max_discount: null,
          min_order_amount: 0,
          coupon_code: edit.coupon_code,
        } as CounterOffer);
      }
      setOffers(running);
    } catch (err) {
      setLoadError(errorText(err));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, with the order the window opened with
  }, []);

  useLoader(load);
  const canDiscount = isManager || staffDiscLimit > 0;

  const available = (item: MenuItemRow) => overrides.get(item.id)?.is_available ?? item.is_available;
  const basePrice = (item: MenuItemRow) => Number(overrides.get(item.id)?.price_override ?? item.price);

  const shown = useMemo(() => {
    if (!items) return [];
    const q = query.trim().toLowerCase();
    // A number (optionally "#12") finds that dish number exactly; anything else searches names
    const no = /^#?\d+$/.test(q) ? Number(q.replace("#", "")) : null;
    if (no !== null && items.some((i) => i.item_no === no)) return items.filter((i) => i.item_no === no);
    return items.filter((i) => (cat === "all" || i.category_id === cat) && (!q || i.name.toLowerCase().includes(q)));
  }, [items, cat, query]);

  const add = (item: MenuItemRow, v?: VariantRow) => {
    const key = v ? `${item.id}:${v.id}` : item.id;
    setLines((prev) => {
      const hit = prev.find((l) => l.key === key);
      if (hit) return prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, l.quantity + 1) } : l));
      return [
        ...prev,
        {
          key,
          itemId: item.id,
          variantId: v?.id,
          name: item.name,
          variantLabel: v?.label,
          diet: v?.diet ?? item.diet,
          unitPrice: v ? Number(v.price) : basePrice(item),
          quantity: 1,
        },
      ];
    });
  };
  const setQty = (key: string, q: number) => setLines((prev) => (q <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, q) } : l))));

  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const discNum = Number(discValue) || 0;
  // By default the offer the website applies by itself (no code), else the first running one
  const defaultOffer = offers.find((o) => !o.coupon_code) ?? offers[0] ?? null;
  // An order entered for an earlier time can't take a running offer
  const offer = backdate.on
    ? null
    : offerChoice === undefined
      ? discType === "none"
        ? defaultOffer
        : null
      : (offers.find((o) => o.id === offerChoice) ?? null);
  const offerShort = offer ? Math.max(0, offer.min_order_amount - subtotal) : 0;
  const offerApplies = !!offer && subtotal > 0 && offerShort === 0;
  const offerDiscount = offerApplies ? counterOfferDiscount(offer, subtotal) : 0;
  const manualDiscount =
    discType === "none" ? 0 : Math.min(subtotal, discType === "percentage" ? Math.round(subtotal * Math.min(discNum, 100)) / 100 : discNum);
  const discount = offerApplies ? offerDiscount : manualDiscount;
  const chooseDiscType = (id: "none" | "flat" | "percentage") => {
    setDiscType(id);
    // A typed discount replaces the offer (the two don't combine)
    if (id !== "none") setOfferChoice(null);
  };
  const chooseOffer = (id: string) => {
    setOfferChoice(id || null);
    if (id) setDiscType("none");
  };
  const totals = counterTotals({
    subtotal,
    discount,
    charges: charges.map((c) => ({ type: c.type, label: c.label, amount: Number(c.amount) || 0 })),
    gst: gstAllowed && gst,
    cafeTax: tax,
    gstInclusive: billing.gstInclusive,
  });
  const taxAmt = totals.tax;
  const total = totals.total;
  const addCharge = () =>
    setCharges((list) => (list.length >= MAX_CHARGES ? list : [...list, { id: ++chargeId.current, type: type === "delivery" && !list.some((c) => c.type === "delivery") ? "delivery" : "packaging", label: "", amount: "" }]));
  const updateCharge = (id: number, patch: Partial<{ type: ChargeType; label: string; amount: string }>) =>
    setCharges((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const count = lines.reduce((s, l) => s + l.quantity, 0);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = phone.replace(/\D/g, "");
    if (!lines.length) return setError(t("no.errNoDish"));
    if (digits && !/^[6-9]\d{9}$/.test(digits.slice(-10))) return setError(t("no.errPhone"));
    if (type === "delivery" && !digits) return setError(t("no.errDeliveryPhone"));
    if (type === "delivery" && address.trim().length < 5) return setError(t("no.errAddress"));
    if (discType !== "none" && (discNum <= 0 || (discType === "percentage" && discNum > 100))) return setError(t("no.errDiscount"));
    if (discType !== "none" && !discReason.trim()) return setError(t("no.errDiscountReason"));
    for (const c of charges) {
      const amt = Number(c.amount);
      if (c.type === "other" && !c.label.trim()) return setError(t("no.errOtherCharge"));
      if (!(amt > 0) || amt > MAX_CHARGE_AMOUNT) return setError(t("no.errChargeAmount", { amount: formatINR(MAX_CHARGE_AMOUNT) }));
    }
    // Staff may keep the discount a manager already gave on an edited order (the database checks it)
    const keptDiscount = !!edit && discType === ea.discount_type && discNum === Number(ea.discount_value);
    if (discType !== "none" && !isManager && !keptDiscount && manualDiscount > Math.round(subtotal * staffDiscLimit) / 100)
      return setError(t("no.errStaffLimit", { limit: staffDiscLimit }));
    const when = backdateValue(canBackdate ? backdate : { ...backdate, on: false });
    if (!when.ok) return setError(when.error);

    const order = {
      customer: { name: name.trim(), phone: digits },
      order_type: type,
      table: type === "dine-in" ? table.trim() : "",
      delivery_address: type === "delivery" ? address.trim() : "",
      notes: notes.trim(),
      discount_type: offerApplies ? "none" : discType,
      discount_value: offerApplies || discType === "none" ? null : discNum,
      discount_reason: offerApplies ? "" : discReason.trim(),
      ...(offerApplies && offer ? { offer_id: offer.id } : {}),
      extra_charges: charges.map((c) => ({ type: c.type, label: c.type === "other" ? c.label.trim() : undefined, amount: Number(c.amount) })),
      gst: gstAllowed && gst,
      lines: lines.map((l) => ({ item_id: l.itemId, variant_id: l.variantId ?? null, quantity: l.quantity })),
    };

    if (edit) {
      setSaving(true);
      try {
        const res = await apiPost<{ order_ref: string }>("orders/update", { orderId: edit.id, version: edit.version, ...order });
        onCreated(res.order_ref, true);
        onClose();
      } catch (err) {
        if (err instanceof ApiError && err.code === "ORDER_CHANGED") {
          // Someone else changed the order since this window opened: load the latest copy.
          // A status change or payment lets the next Save through (see editTarget).
          onOrderChanged?.();
          setError(t("no.errOrderChanged"));
          return;
        }
        const msg = errorText(err);
        setError(/update_staff_order_v1|could not find the function/i.test(msg) ? t("no.errEditMigration") : msg);
      } finally {
        setSaving(false);
      }
      return;
    }

    setSaving(true);
    try {
      // The outlet is decided by the server; the database prices every line again
      const res = await apiPost<{ order_ref: string; charges?: number }>("orders/create", {
        idempotency_key: idemKey.current,
        ...order,
        status: confirmed ? "confirmed" : "pending",
        paid,
        payment_mode: payMode,
        ...(when.iso ? { ordered_at: when.iso } : {}),
      });
      // Before migration 0013 the database ignores charges and GST: say so instead of failing silently
      if ((charges.length > 0 || (gstAllowed && gst)) && res.charges === undefined) {
        window.alert(t("no.noChargesAlert", { ref: res.order_ref }));
      }
      onCreated(res.order_ref);
      onClose();
    } catch (err) {
      const msg = errorText(err);
      setError(/create_staff_order_v1|could not find the function/i.test(msg) ? t("no.errCreateMigration") : msg);
      idemKey.current = newKey();
    } finally {
      setSaving(false);
    }
  };

  const seg = (on: boolean) =>
    cn("flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition", on ? "bg-brand text-on-brand shadow-card" : "text-ink-muted hover:text-ink");

  return (
    <form onSubmit={submit} className="flex max-h-[92dvh] min-h-0 w-full min-w-0 flex-col">
      <header className="border-b border-line px-4 py-3.5 pr-14 sm:px-5">
        <h2 id="new-order-title" className="font-display text-lg font-bold text-ink">
          {edit ? t("no.editTitle", { ref: edit.order_ref }) : t("no.newTitle")}
        </h2>
        <p className="text-xs text-ink-muted">
          {edit
            ? t("no.editHint")
            : t("no.newHint", { branch: branch.name })}
        </p>
      </header>

      <div className="grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1fr)] overflow-y-auto md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:overflow-hidden">
        {/* Menu */}
        <section aria-label={t("no.menu")} className="flex min-h-0 min-w-0 flex-col border-line md:border-r">
          <div className="space-y-2 border-b border-line p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("no.searchPlaceholder")} aria-label={t("no.searchLabel")} className={cn(inputClass, "pl-9")} />
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {[{ id: "all", name: t("common.all") }, ...cats].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCat(c.id)}
                  className={cn(
                    "shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition",
                    cat === c.id ? "bg-brand text-on-brand" : "border border-line bg-surface text-ink-muted hover:text-ink"
                  )}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-64 flex-1 overflow-y-auto p-3 md:min-h-0">
            {loadError ? (
              <Notice tone="error">{loadError}</Notice>
            ) : !items ? (
              <Loading label={t("no.loadingMenu")} />
            ) : shown.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink-muted">{t("no.noMatch")}</p>
            ) : (
              <ul className="space-y-1.5">
                {shown.map((item) => {
                  const variants = [...(item.menu_item_variants ?? [])].sort((a, b) => a.sort_order - b.sort_order);
                  const soldOut = !available(item);
                  return (
                    <li key={item.id} className={cn("rounded-xl border border-line bg-surface p-2.5", soldOut && "opacity-55")}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <DietMark diet={item.diet} size="sm" />
                          {item.item_no && <span className="shrink-0 font-mono text-[11px] font-bold text-ink-subtle">#{item.item_no}</span>}
                          <span className="truncate text-sm font-semibold text-ink">{item.name}</span>
                          {soldOut && <span className="shrink-0 rounded-md bg-danger-soft px-1.5 py-0.5 text-[10px] font-bold text-danger-ink">{t("no.soldOut")}</span>}
                        </div>
                        {variants.length === 0 && (
                          <button
                            type="button"
                            disabled={soldOut}
                            onClick={() => add(item)}
                            className="flex shrink-0 items-center gap-1 rounded-lg bg-brand-soft px-2.5 py-1.5 text-xs font-bold text-brand-soft-ink transition hover:bg-brand hover:text-on-brand disabled:pointer-events-none"
                          >
                            <Plus className="size-3.5" aria-hidden /> {formatINR(basePrice(item))}
                          </button>
                        )}
                      </div>
                      {variants.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {variants.map((v) => (
                            <button
                              key={v.id}
                              type="button"
                              disabled={soldOut || !v.is_available}
                              onClick={() => add(item, v)}
                              className="flex items-center gap-1 rounded-lg border border-line bg-surface-2 px-2 py-1 text-xs font-semibold text-ink transition hover:border-brand hover:text-brand-text disabled:opacity-50"
                            >
                              <Plus className="size-3" aria-hidden /> {v.label} · {formatINR(Number(v.price))}
                            </button>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Ticket */}
        <section aria-label={t("no.details")} className="flex min-h-0 min-w-0 flex-col bg-surface-2/50">
          <div className="flex-1 space-y-4 p-3 md:overflow-y-auto">
            <div>
              <p className="mb-1.5 text-xs font-semibold text-ink-muted">
                {t("no.items")} {count > 0 && <span className="text-ink-subtle">({count})</span>}
              </p>
              {lines.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line p-4 text-center text-xs text-ink-subtle">{t("no.tapToAdd")}</p>
              ) : (
                <ul className="space-y-1.5">
                  {lines.map((l) => (
                    <li key={l.key} className="flex items-center gap-2 rounded-xl border border-line bg-surface p-2">
                      <DietMark diet={l.diet} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-ink">
                          {l.name}
                          {l.variantLabel && <span className="font-medium text-ink-muted"> · {l.variantLabel}</span>}
                        </p>
                        <p className="text-[11px] tabular-nums text-ink-subtle">{formatINR(l.unitPrice * l.quantity)}</p>
                      </div>
                      <div className="flex items-center rounded-lg border border-line">
                        <button type="button" onClick={() => setQty(l.key, l.quantity - 1)} aria-label={t("no.oneLess", { name: l.name })} className="p-1.5 text-ink-muted hover:text-ink">
                          {l.quantity === 1 ? <Trash2 className="size-3.5" aria-hidden /> : <Minus className="size-3.5" aria-hidden />}
                        </button>
                        <span className="w-6 text-center text-xs font-bold tabular-nums">{l.quantity}</span>
                        <button type="button" onClick={() => setQty(l.key, l.quantity + 1)} aria-label={t("no.oneMore", { name: l.name })} className="p-1.5 text-ink-muted hover:text-ink">
                          <Plus className="size-3.5" aria-hidden />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-ink-muted">{t("no.service")}</p>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-surface p-1">
                {TYPES.map(({ id, label, icon: Icon }) => (
                  <button key={id} type="button" aria-pressed={type === id} onClick={() => setType(id)} className={seg(type === id)}>
                    <Icon className="size-3.5" aria-hidden /> {t(label)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {type === "dine-in" && (
                <label className="col-span-2 block text-xs font-semibold text-ink-muted">
                  {t("no.table")}
                  <input value={table} onChange={(e) => setTable(e.target.value)} maxLength={30} placeholder={t("no.tablePlaceholder")} className={cn(inputClass, "mt-1")} />
                </label>
              )}
              <label className="block text-xs font-semibold text-ink-muted">
                {t("no.customerName")}
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={t("no.optional")} className={cn(inputClass, "mt-1")} />
              </label>
              <label className="block text-xs font-semibold text-ink-muted">
                {t("no.phone")} {type !== "delivery" && <span className="font-normal text-ink-subtle">{t("no.optionalParen")}</span>}
                <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={14} placeholder={t("no.phonePlaceholder")} className={cn(inputClass, "mt-1")} />
              </label>
              {type === "delivery" && (
                <label className="col-span-2 block text-xs font-semibold text-ink-muted">
                  {t("no.deliveryAddress")}
                  <textarea value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} rows={2} className={cn(inputClass, "mt-1 resize-none")} />
                </label>
              )}
              <label className="col-span-2 block text-xs font-semibold text-ink-muted">
                {t("no.kitchenNotes")} <span className="font-normal text-ink-subtle">{t("no.optionalParen")}</span>
                <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder={t("no.notesPlaceholder")} className={cn(inputClass, "mt-1")} />
              </label>
            </div>

            {!edit && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="mb-1.5 text-xs font-semibold text-ink-muted">{t("no.startAs")}</p>
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1">
                  <button type="button" aria-pressed={confirmed} onClick={() => setConfirmed(true)} className={seg(confirmed)}>
                    {t("status.confirmed")}
                  </button>
                  <button type="button" aria-pressed={!confirmed} onClick={() => setConfirmed(false)} className={seg(!confirmed)}>
                    {t("status.pending")}
                  </button>
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-ink-muted">{t("no.bill")}</p>
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1">
                  <button type="button" aria-pressed={!paid} onClick={() => setPaid(false)} className={seg(!paid)}>
                    {t("payStatus.unpaid")}
                  </button>
                  <button type="button" aria-pressed={paid} onClick={() => setPaid(true)} className={seg(paid)}>
                    {t("payStatus.paid")}
                  </button>
                </div>
              </div>
            </div>

            )}

            {/* The payment mode is asked only when the bill is paid now; otherwise when it is marked paid */}
            {!edit && paid && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-ink-muted">{t("no.paidBy")}</p>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-surface p-1">
                {PAY_MODES.map((m) => (
                  <button key={m.id} type="button" aria-pressed={payMode === m.id} onClick={() => setPayMode(m.id)} className={seg(payMode === m.id)}>
                    {t(m.label)}
                  </button>
                ))}
              </div>
            </div>
            )}

            {canBackdate && (
              <BackdateField
                value={backdate}
                onChange={setBackdate}
                note={offers.length > 0 ? t("no.backdateNote") : undefined}
              />
            )}

            {offers.length > 0 && !backdate.on && (
              <div>
                <label htmlFor="counter-offer" className="mb-1.5 block text-xs font-semibold text-ink-muted">
                  {t("no.offer")}
                </label>
                <select id="counter-offer" value={offer?.id ?? ""} onChange={(e) => chooseOffer(e.target.value)} className={inputClass}>
                  <option value="">{t("no.noOffer")}</option>
                  {offers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {offerLabel(t, o)}
                    </option>
                  ))}
                </select>
                {offer && offerShort > 0 && subtotal > 0 && (
                  <p className="mt-1 text-[11px] text-ink-subtle">{t("no.addMore", { amount: formatINR(offerShort) })}</p>
                )}
              </div>
            )}

            {canDiscount ? (
              <div>
                <p className="mb-1.5 text-xs font-semibold text-ink-muted">
                  {t("no.discount")}{!isManager && <span className="font-normal text-ink-subtle">{t("no.upToPercent", { limit: staffDiscLimit })}</span>}
                </p>
                <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-surface p-1">
                  {(
                    [
                      ["none", "no.discNone"],
                      ["flat", "no.discFlat"],
                      ["percentage", "no.discPercent"],
                    ] as const
                  ).map(([id, label]) => (
                    <button key={id} type="button" aria-pressed={discType === id} onClick={() => chooseDiscType(id)} className={seg(discType === id)}>
                      {t(label)}
                    </button>
                  ))}
                </div>
                {discType !== "none" && (
                  <div className="mt-2 grid grid-cols-[6rem_1fr] gap-2">
                    <input
                      value={discValue}
                      onChange={(e) => setDiscValue(e.target.value.replace(/[^\d.]/g, ""))}
                      inputMode="decimal"
                      placeholder={discType === "flat" ? "₹" : "%"}
                      aria-label={discType === "flat" ? t("no.discRupees") : t("no.discPercentLabel")}
                      className={inputClass}
                    />
                    <input value={discReason} onChange={(e) => setDiscReason(e.target.value)} maxLength={120} placeholder={t("no.discReason")} aria-label={t("no.discReasonLabel")} className={inputClass} />
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-ink-subtle">{t("no.managerDiscount")}</p>
            )}

            {/* Extra charges */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <p className="text-xs font-semibold text-ink-muted">{t("no.extraCharges")}</p>
                {charges.length < MAX_CHARGES && (
                  <button type="button" onClick={addCharge} className="flex items-center gap-1 text-xs font-semibold text-brand-text hover:underline">
                    <Plus className="size-3.5" aria-hidden /> {t("no.addCharge")}
                  </button>
                )}
              </div>
              {charges.length === 0 ? (
                <p className="text-[11px] text-ink-subtle">{t("no.chargesHint")}</p>
              ) : (
                <ul className="space-y-2">
                  {charges.map((c) => (
                    <li key={c.id} className="grid grid-cols-[1fr_5.5rem_auto] gap-2">
                      <select
                        value={c.type}
                        onChange={(e) => updateCharge(c.id, { type: e.target.value as ChargeType })}
                        aria-label={t("no.chargeType")}
                        className={inputClass}
                      >
                        {CHARGE_TYPES.map((ct) => (
                          <option key={ct.value} value={ct.value}>
                            {chargeLabel(ct.value)}
                          </option>
                        ))}
                      </select>
                      <input
                        value={c.amount}
                        onChange={(e) => updateCharge(c.id, { amount: e.target.value.replace(/[^\d.]/g, "") })}
                        inputMode="decimal"
                        placeholder="₹"
                        aria-label={t("no.chargeAmount")}
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={() => setCharges((list) => list.filter((x) => x.id !== c.id))}
                        aria-label={t("no.removeCharge")}
                        className="rounded-xl p-2 text-ink-subtle transition hover:bg-danger-soft hover:text-danger-ink"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                      {c.type === "other" && (
                        <input
                          value={c.label}
                          onChange={(e) => updateCharge(c.id, { label: e.target.value })}
                          maxLength={40}
                          placeholder={t("no.otherPlaceholder")}
                          aria-label={t("no.otherLabel")}
                          className={cn(inputClass, "col-span-3")}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* GST: with tax-inclusive prices the bill gets its GST lines on "Generate bill" (or here), the total never changes */}
            {noGstin ? (
              <p className="rounded-xl border border-line bg-surface p-2.5 text-xs text-ink-subtle">
                <span className="block font-semibold text-ink">{t("no.noGst")}</span>
                {t("no.noGstHint")}
              </p>
            ) : billing.gstInclusive && billing.invoiceOnDemand ? (
              <p className="rounded-xl border border-line bg-surface p-2.5 text-xs text-ink-subtle">
                <span className="block font-semibold text-ink">{t("no.pricesInclGst")}</span>
                {t("no.pressGenerate")} <strong>{t("no.generateBill")}</strong> {t("no.pressGenerateRest")}
              </p>
            ) : (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-surface p-2.5">
              <input type="checkbox" checked={gst} onChange={(e) => setGst(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-brand)]" />
              <span className="text-xs">
                <span className="block font-semibold text-ink">{billing.gstInclusive ? t("no.showGst") : t("no.addGst")}</span>
                <span className="text-ink-subtle">
                  {billing.gstInclusive ? t("no.gstInclHint") : t("no.gstAddHint")}
                </span>
              </span>
            </label>
            )}
          </div>

          {/* Totals + submit */}
          <div className="space-y-2 border-t border-line bg-surface p-3">
            <dl className="space-y-0.5 text-xs">
              <div className="flex justify-between text-ink-muted">
                <dt>{t("common.subtotal")}</dt>
                <dd className="tabular-nums">{formatINR(subtotal)}</dd>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-success-ink">
                  <dt>{offerApplies && offer ? t("no.offerLine", { title: offer.title }) : t("no.discount")}</dt>
                  <dd className="tabular-nums">−{formatINR(discount)}</dd>
                </div>
              )}
              {charges.map((c) =>
                Number(c.amount) > 0 ? (
                  <div key={c.id} className="flex justify-between text-ink-muted">
                    <dt>{c.type === "other" ? c.label.trim() || t("charge.otherCharge") : chargeLabel(c.type)}</dt>
                    <dd className="tabular-nums">{formatINR(Number(c.amount))}</dd>
                  </div>
                ) : null
              )}
              {gstAllowed && gst ? (
                <>
                  {billing.gstInclusive && (
                    <div className="flex justify-between text-ink-muted">
                      <dt>{t("no.taxable")}</dt>
                      <dd className="tabular-nums">{formatINR(totals.taxable)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between text-ink-muted">
                    <dt>CGST 2.5%{billing.gstInclusive ? t("no.incl") : ""}</dt>
                    <dd className="tabular-nums">{formatINR(totals.cgst)}</dd>
                  </div>
                  <div className="flex justify-between text-ink-muted">
                    <dt>SGST 2.5%{billing.gstInclusive ? t("no.incl") : ""}</dt>
                    <dd className="tabular-nums">{formatINR(totals.sgst)}</dd>
                  </div>
                </>
              ) : (
                taxAmt > 0 && (
                  <div className="flex justify-between text-ink-muted">
                    <dt>{t("no.tax")}</dt>
                    <dd className="tabular-nums">{formatINR(taxAmt)}</dd>
                  </div>
                )
              )}
              <div className="flex justify-between pt-1 text-base font-extrabold text-ink">
                <dt>{t("common.total")}</dt>
                <dd className="tabular-nums">{formatINR(total)}</dd>
              </div>
            </dl>
            {error && <Notice tone="error">{error}</Notice>}
            <button
              type="submit"
              disabled={saving || lines.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-on-brand shadow-card transition hover:bg-brand-hover disabled:opacity-50"
            >
              {saving ? <Spinner className="size-4" /> : <Check className="size-4" aria-hidden />}
              {edit ? t("no.saveChanges", { amount: formatINR(total) }) : paid ? t("no.createPaid", { amount: formatINR(total) }) : t("no.create", { amount: formatINR(total) })}
            </button>
          </div>
        </section>
      </div>
    </form>
  );
}
