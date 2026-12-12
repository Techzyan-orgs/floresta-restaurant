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

export interface GstBreakdown {
  cgst_rate: number;
  sgst_rate: number;
  taxable: number;
  cgst: number;
  sgst: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function chargeLabel(c: { type: ChargeType; label?: string }): string {
  return c.type === "other" ? (c.label ?? "").trim() || "Other" : CHARGE_TYPES.find((t) => t.value === c.type)!.label;
}

/**
 * Totals for a counter order: items − discount + charges, then either GST
 * (CGST + SGST on that amount) or the cafe's usual tax (on items − discount,
 * only when prices exclude tax).
 */
export function counterTotals(input: {
  subtotal: number;
  discount: number;
  charges: ExtraCharge[];
  gst: boolean;
  cafeTax: { rate: number; included: boolean };
}) {
  const charges = round2(input.charges.reduce((s, c) => s + (c.amount > 0 ? round2(c.amount) : 0), 0));
  const taxable = round2(input.subtotal - input.discount + charges);
  const cgst = input.gst ? round2(taxable * GST_HALF_RATE) : 0;
  const sgst = input.gst ? round2(taxable * GST_HALF_RATE) : 0;
  const tax = input.gst ? round2(cgst + sgst) : input.cafeTax.included ? 0 : round2((input.subtotal - input.discount) * input.cafeTax.rate);
  return { charges, taxable, cgst, sgst, tax, total: round2(taxable + tax) };
}
