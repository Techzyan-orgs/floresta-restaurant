import type { GstBreakdown, StoredCharge } from "./billing";
/** Row shapes the admin portal reads through Supabase (RLS-scoped to the signed-in member's cafe). */

export type MemberRole = "owner" | "manager" | "staff";

export interface OrderItemRow {
  id: string;
  /** Menu dish and option (counter orders; empty on custom-order lines) */
  item_id?: string | null;
  variant_id?: string | null;
  item_name: string;
  variant_label: string | null;
  /** Empty on custom-order lines (migration 0023) */
  diet: "veg" | "nonveg" | null;
  unit_price: number;
  quantity: number;
  line_total: number;
  /** SAC / HSN code of the line (custom orders, migration 0025) */
  sac?: string | null;
}

/** Business customer on the bill (migration 0025) */
export interface BuyerDetails {
  name: string;
  gstin?: string;
  address?: string;
}

export interface OrderRow {
  id: string;
  order_ref: string;
  order_number: number;
  customer_name: string;
  customer_phone: string;
  /** "custom": a free bill from the Custom order form (migration 0023) */
  order_type: "delivery" | "takeaway" | "dine-in" | "custom";
  delivery_address: string | null;
  notes: string | null;
  status: string;
  payment_mode: "cash" | "upi" | "card" | "online";
  payment_status: "unpaid" | "paid" | "refunded";
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total: number;
  coupon_code: string | null;
  source: "web" | "pos";
  /** Counter orders: table, discount reason, and who took the order (name kept from migration 0012 on) */
  attributes?: {
    table?: string;
    discount_type?: "flat" | "percentage";
    discount_value?: number;
    discount_reason?: string;
    offer_title?: string;
    /** Last edit of a counter order (1.27.0) */
    edited_at?: string;
    edited_by_name?: string;
    edit_count?: number;
    created_by?: string;
    created_by_name?: string;
    /** Migration 0013: extra charges and the GST split (only when the bill was made with GST) */
    extra_charges?: StoredCharge[];
    charges_total?: number;
    gst?: GstBreakdown;
    /** GST tax-invoice number, e.g. "INV/26-27/00001" (financial-year series, only on GST bills) */
    invoice_no?: string;
    invoice_fy?: string;
    /** When "Generate bill" issued the number (bills on demand, migration 0023) */
    invoice_at?: string;
    /** Custom orders (0023): what the bill is for and the free name/value fields */
    custom?: { category: string; fields: { label: string; value: string }[]; bill_type?: BillType; /** Printed on the bill (1.25.0) */ details?: string };
    /** Business customer (0025): printed on the tax invoice, locked once issued */
    buyer?: BuyerDetails;
    /** Credit notes issued against this invoice so far (0025) */
    credited?: number;
    /** Part payments (0023): total received so far (absent = none recorded) */
    amount_paid?: number;
  } | null;
  /** When the order happened (for a backdated order: the time it was taken, not entered) */
  created_at: string;
  /** When it was entered (1.27.0; differs from created_at only for backdated orders; empty on older orders) */
  recorded_at?: string | null;
  offer_id?: string | null;
  status_updated_at: string;
  order_items?: OrderItemRow[];
  /** Goes up on every change (migration 0027); sent back so a change from an old screen is refused */
  version?: number;
}

export const ORDER_COLUMNS =
  "id, order_ref, order_number, customer_name, customer_phone, order_type, delivery_address, notes, status, payment_mode, payment_status, subtotal, discount_amount, tax_amount, total, coupon_code, source, attributes, created_at, status_updated_at";

/** "*" and order_items(*): pick up columns (orders.version, 0027) added later (sac, 0025) without failing on a database that doesn't have them yet */
export const ORDER_WITH_ITEMS = `*, order_items(*)`;

export type BillType = "restaurant" | "room" | "other";

/** A credit note against an issued invoice (migration 0025) */
export interface CreditNoteRow {
  id: string;
  note_no: string;
  invoice_no: string;
  reason: string;
  amount: number;
  gst: { taxable: number; cgst: number; sgst: number; rates?: { rate: number; taxable: number; cgst: number; sgst: number }[] };
  created_by_name: string | null;
  created_at: string;
}

export interface Workflow {
  statuses: string[];
  transitions: Record<string, string[]>;
}

export const DEFAULT_WORKFLOW: Workflow = {
  statuses: ["pending", "confirmed", "preparing", "ready", "out_for_delivery", "completed", "cancelled"],
  transitions: {
    pending: ["confirmed", "cancelled"],
    confirmed: ["preparing", "cancelled"],
    preparing: ["ready", "cancelled"],
    ready: ["out_for_delivery", "completed"],
    out_for_delivery: ["completed"],
    completed: [],
    cancelled: [],
  },
};

export const TERMINAL_STATUSES = ["completed", "cancelled"];

export const STATUS_LABEL: Record<string, string> = {
  pending: "New",
  confirmed: "Confirmed",
  preparing: "Preparing",
  ready: "Ready",
  out_for_delivery: "Out for delivery",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** Button text for moving an order INTO a status */
export const STATUS_ACTION: Record<string, string> = {
  confirmed: "Accept order",
  preparing: "Start preparing",
  ready: "Mark ready",
  out_for_delivery: "Out for delivery",
  completed: "Complete",
  cancelled: "Cancel",
};

export const STATUS_TONE: Record<string, string> = {
  pending: "bg-danger-soft text-danger-ink",
  confirmed: "bg-info-soft text-info-ink",
  preparing: "bg-warning-soft text-warning-ink",
  ready: "bg-brand-soft text-brand-soft-ink",
  out_for_delivery: "bg-accent-soft text-accent-soft-ink",
  completed: "bg-success-soft text-success-ink",
  cancelled: "bg-surface-2 text-ink-muted",
};

export const ORDER_TYPE_LABEL: Record<OrderRow["order_type"], string> = {
  delivery: "Delivery",
  takeaway: "Takeaway",
  "dine-in": "Dine-in",
  custom: "Custom",
};

/** The customer's name, or "No name" when the order was taken without one (stored empty, migration 0024) */
export const customerLabel = (o: Pick<OrderRow, "customer_name">) => o.customer_name?.trim() || "No name";

/** "Guest House" for a custom order, else Dine-in / Takeaway / Delivery */
export const orderTypeLabel = (o: Pick<OrderRow, "order_type" | "attributes">) =>
  o.order_type === "custom" ? (o.attributes?.custom?.category ?? "Custom") : ORDER_TYPE_LABEL[o.order_type];

/**
 * Received and due. Orders marked paid without recorded amounts (before part payments,
 * or with "Mark paid") count as paid in full.
 */
export function paymentProgress(o: Pick<OrderRow, "total" | "payment_status" | "attributes">) {
  const total = num(o.total);
  const recorded = o.attributes?.amount_paid != null ? num(o.attributes.amount_paid) : null;
  const paid = o.payment_status === "paid" ? Math.max(total, recorded ?? 0) : (recorded ?? 0);
  return { total, paid, due: Math.max(0, Math.round((total - paid) * 100) / 100), partial: o.payment_status === "unpaid" && paid > 0 };
}

export const PAYMENT_MODE_LABEL: Record<OrderRow["payment_mode"], string> = {
  cash: "Cash",
  upi: "UPI",
  card: "Card",
  // Stored as "online" (unchanged value); shown as "Bank" (bank transfer)
  online: "Bank",
};

export interface OfferRow {
  id: string;
  title: string;
  tagline: string | null;
  description: string;
  discount_type: "percentage" | "flat" | "none";
  discount_value: number;
  max_discount: number | null;
  coupon_code: string | null;
  min_order_amount: number;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  cta_text: string;
  cta_href: string;
  /** Repeating offers (migration 0018): ISO weekdays 1–7 and an optional daily window, India time. Undefined before the migration. */
  repeat_days?: number[] | null;
  daily_from?: string | null;
  daily_to?: string | null;
}

export interface CategoryRow {
  id: string;
  name: string;
  description: string | null;
  group_name: string | null;
  sort_order: number;
  is_active: boolean;
  image_url?: string | null;
}

export interface VariantRow {
  id: string;
  label: string;
  price: number;
  diet: "veg" | "nonveg" | null;
  is_available: boolean;
  sort_order: number;
}

export interface MenuItemRow {
  id: string;
  /** Serial dish number within the cafe (migration 0014); missing before it */
  item_no?: number;
  category_id: string;
  name: string;
  description: string | null;
  portion: string | null;
  diet: "veg" | "nonveg";
  price: number;
  is_available: boolean;
  is_bestseller: boolean;
  is_chefs_pick: boolean;
  is_spicy: boolean;
  is_new: boolean;
  image_url: string | null;
  tags: string[];
  sort_order: number;
  menu_item_variants?: VariantRow[];
}

/** URL-safe id from a name ("Chilli Chicken (Dry)" → "chilli-chicken-dry"), within the DB's id pattern. */
export function slugify(name: string, max = 60): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, max);
}

const IST_OFFSET_MS = 330 * 60 * 1000;

/** Midnight in India (the cafe's timezone), `daysAgo` days back, as a Date. */
export function istDayStart(daysAgo = 0): Date {
  const istNow = Date.now() + IST_OFFSET_MS;
  const istMidnight = Math.floor(istNow / 86_400_000) * 86_400_000;
  return new Date(istMidnight - daysAgo * 86_400_000 - IST_OFFSET_MS);
}

/** "YYYY-MM-DD" of a timestamp in India. */
export function istDateKey(iso: string | Date): string {
  return new Date(new Date(iso).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

const timeFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
const dateTimeFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

export const fmtTime = (iso: string) => timeFmt.format(new Date(iso));
export const fmtDateTime = (iso: string) => dateTimeFmt.format(new Date(iso));

/** Entered later for an earlier time (1.27.0): the order's time and its entry time differ */
export const isBackdated = (o: { created_at: string; recorded_at?: string | null }) =>
  !!o.recorded_at && new Date(o.recorded_at).getTime() - new Date(o.created_at).getTime() > 60_000;

export function timeAgo(iso: string, now = Date.now()): string {
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  return fmtDateTime(iso);
}

/** Supabase numeric columns arrive as strings or numbers; normalise. */
export const num = (v: unknown) => (v == null ? 0 : Number(v));
