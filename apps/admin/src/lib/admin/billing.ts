/**
 * Counter-order money maths, shared by the New order form (live preview) and
 * tests. The database (api.create_staff_order_v1, migration 0013) computes the
 * real figures with the same rules; the printed bill shows what it stored.
 */

export type ChargeType = "delivery" | "packaging" | "service" | "other";

export const CHARGE_TYPES: { value: ChargeType; label: string }[] = [
  { value: "delivery", label: "Delivery charge" },
  { value: "packaging", label: "Packaging charge" },
  { value: "service", label: "Service charge" },
  { value: "other", label: "Other" },
];

export const MAX_CHARGES = 5;
export const MAX_CHARGE_AMOUNT = 10_000;
/** CGST and SGST, each 2.5% (restaurant service, 5% GST in total) */
export const GST_HALF_RATE = 0.025;

export interface ExtraCharge {
  type: ChargeType;
  /** Only for "other" */
  label?: string;
  amount: number;
}

export interface StoredCharge {
  type: ChargeType;
  label: string;
  amount: number;
}

export interface GstRateLine {
  /** Total GST rate, e.g. 5 = CGST 2.5% + SGST 2.5% */
  rate: number;
  amount: number;
  taxable: number;
  cgst: number;
  sgst: number;
}

export interface GstBreakdown {
  /** Missing on custom orders with several rates (see rates) */
  cgst_rate?: number;
  sgst_rate?: number;
  taxable: number;
  cgst: number;
  sgst: number;
  /** Migration 0023: prices included the GST (worked out of the price, not added) */
  inclusive?: boolean;
  /** Custom orders: one line per rate */
  rates?: GstRateLine[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function chargeLabel(c: { type: ChargeType; label?: string }): string {
  return c.type === "other" ? (c.label ?? "").trim() || "Other" : CHARGE_TYPES.find((t) => t.value === c.type)!.label;
}

/**
 * GST on an amount at a total rate (5 = CGST 2.5% + SGST 2.5%), as private.gst_split
 * (migration 0023) computes it. inclusive: the amount already contains the tax and
 * stays the total; otherwise the tax is added. CGST and SGST are always equal.
 */
export function gstSplit(amount: number, rate: number, inclusive: boolean) {
  if (inclusive) {
    const half = round2((amount * rate) / (2 * (100 + rate)));
    return { taxable: round2(amount - 2 * half), cgst: half, sgst: half, tax: round2(2 * half), gross: round2(amount) };
  }
  const half = round2((amount * rate) / 200);
  return { taxable: round2(amount), cgst: half, sgst: half, tax: round2(2 * half), gross: round2(amount + 2 * half) };
}

/**
 * Totals for a counter order: items − discount + charges, then either GST
 * (CGST + SGST of that amount: added on top, or worked out of it when the cafe's
 * prices include GST) or the cafe's usual tax (on items − discount, only when
 * prices exclude tax).
 */
export function counterTotals(input: {
  subtotal: number;
  discount: number;
  charges: ExtraCharge[];
  gst: boolean;
  cafeTax: { rate: number; included: boolean };
  /** cafe_settings.gst_inclusive (migration 0023) */
  gstInclusive?: boolean;
}) {
  const charges = round2(input.charges.reduce((s, c) => s + (c.amount > 0 ? round2(c.amount) : 0), 0));
  const amount = round2(input.subtotal - input.discount + charges);
  if (input.gst) {
    const g = gstSplit(amount, 5, !!input.gstInclusive);
    return { charges, taxable: g.taxable, cgst: g.cgst, sgst: g.sgst, tax: g.tax, total: g.gross };
  }
  const tax = input.cafeTax.included ? 0 : round2((input.subtotal - input.discount) * input.cafeTax.rate);
  return { charges, taxable: amount, cgst: 0, sgst: 0, tax, total: round2(amount + tax) };
}

/** GST rates a custom-order line can carry */
export const CUSTOM_GST_RATES = [0, 5, 12, 18, 28] as const;

export interface CustomLine {
  description: string;
  quantity: number;
  unitPrice: number;
  gstRate: number;
}

/** Totals for a custom order, per GST rate, as api.create_custom_order_v1 computes them. */
export function customTotals(lines: CustomLine[], inclusive: boolean) {
  const byRate = new Map<number, number>();
  let subtotal = 0;
  for (const l of lines) {
    if (!(l.quantity > 0) || !(l.unitPrice >= 0)) continue;
    const lt = round2(l.unitPrice * l.quantity);
    subtotal = round2(subtotal + lt);
    byRate.set(l.gstRate, round2((byRate.get(l.gstRate) ?? 0) + lt));
  }
  const rates = [...byRate.entries()]
    .sort(([a], [b]) => a - b)
    .map(([rate, amount]) => ({ rate, amount, ...gstSplit(amount, rate, inclusive) }));
  const sum = (k: "taxable" | "cgst" | "sgst" | "tax" | "gross") => round2(rates.reduce((s, r) => s + r[k], 0));
  return { subtotal, rates, taxable: sum("taxable"), cgst: sum("cgst"), sgst: sum("sgst"), tax: sum("tax"), total: sum("gross") };
}
