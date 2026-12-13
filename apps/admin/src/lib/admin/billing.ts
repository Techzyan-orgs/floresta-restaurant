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

/**
 * Bill types for custom orders and the service code (SAC) and GST rate each line
 * starts with. Staff can change both per line; the accountant has the final word.
 *   Restaurant service 996331 at 5%; room accommodation 996311 at 5% up to
 *   ₹7,500 per unit per day, 18% above (rates from 22 Sep 2025).
 */
export const BILL_TYPES = {
  restaurant: { label: "Restaurant / food", sac: "996331", rate: 5 },
  room: { label: "Room / stay", sac: "996311", rate: 5 },
  other: { label: "Other", sac: "", rate: 18 },
} as const;
export const RESTAURANT_SAC = "996331";

/** Suggested GST rate for a room line from its price per unit per day */
export const roomGstRate = (pricePerDay: number) => (pricePerDay > 7500 ? 18 : 5);

/** GSTIN format: 2-digit state code, PAN, entity number, Z, check character */
export const isGstin = (v: string) => /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v.trim().toUpperCase());
export const isSac = (v: string) => /^[0-9]{4,8}$/.test(v.replace(/\s/g, ""));

/** State from the first two digits of a GSTIN (place of supply for intra-state supplies) */
const GST_STATES: Record<string, string> = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand",
  "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim",
  "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur", "15": "Mizoram", "16": "Tripura", "17": "Meghalaya",
  "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh",
  "24": "Gujarat", "26": "Dadra and Nagar Haveli and Daman and Diu", "27": "Maharashtra", "29": "Karnataka", "30": "Goa",
  "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry", "35": "Andaman and Nicobar Islands",
  "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh",
};
export const gstState = (gstin: string) => {
  const code = gstin.trim().slice(0, 2);
  return GST_STATES[code] ? `${code}-${GST_STATES[code]}` : null;
};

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

/**
 * What a custom order's line quantity counts: nights only for a Guest House order billed
 * as "Room / stay", else a plain quantity. Older orders saved without a bill type count
 * as room bills (Guest House always started as one).
 */
export const quantityLabel = (category: string | null | undefined, billType: string | null | undefined): "Nights" | "Qty" =>
  (category ?? "").trim().toLowerCase() === "guest house" && (billType ?? "room") === "room" ? "Nights" : "Qty";
