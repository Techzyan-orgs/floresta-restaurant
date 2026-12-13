import { describe, expect, it } from "vitest";
import { buildDailyClose, buildSacSummary, type DayPayment } from "@/lib/admin/reports";
import { buildDailyCloseHtml, buildKotHtml } from "@/lib/admin/bill";
import type { OrderRow } from "@/lib/admin/types";

const order = (o: Partial<OrderRow>): OrderRow =>
  ({
    id: "o1", order_ref: "FL-1", order_number: 1, customer_name: "", customer_phone: "", order_type: "takeaway", delivery_address: null, notes: null,
    status: "completed", payment_mode: "cash", payment_status: "unpaid", subtotal: 0, discount_amount: 0, tax_amount: 0, total: 0, coupon_code: null,
    source: "pos", attributes: {}, created_at: "2026-12-13T06:00:00Z", status_updated_at: null, order_items: [], ...o,
  }) as OrderRow;
const START = "2026-12-12T18:30:00.000Z";
const END = "2026-12-13T18:30:00.000Z";
const pay = (p: Partial<DayPayment>): DayPayment => ({ id: Math.random().toString(), order_id: "o1", amount: 0, method: "cash", voided_at: null, created_at: "2026-12-13T07:00:00Z", ...p });

describe("daily close", () => {
  it("adds up sales, money by method, voids and dues from the records", () => {
    const orders = [
      order({ id: "a", order_ref: "A", total: 500, tax_amount: 23.81, discount_amount: 20, payment_status: "paid" }),
      order({ id: "b", order_ref: "B", order_type: "dine-in", total: 1000, attributes: { amount_paid: 400 } }),
      order({ id: "c", order_ref: "C", total: 300, status: "cancelled" }),
      order({ id: "d", order_ref: "D", total: 250, payment_status: "paid", payment_mode: "upi" }),
    ];
    const payments = [
      pay({ order_id: "a", amount: 500, method: "cash" }),
      pay({ order_id: "b", amount: 400, method: "upi" }),
      pay({ order_id: "b", amount: 100, method: "cash", voided_at: "2026-12-13T08:00:00Z", void_reason: "typo", order_ref: "B" }),
      pay({ order_id: "old", amount: 200, method: "card" }),
      pay({ order_id: "old2", amount: 999, method: "cash", created_at: "2026-12-12T10:00:00Z" }),
    ];
    const r = buildDailyClose(orders, payments, START, END);
    expect(r.orders).toEqual({ count: 3, gross: 1750, discount: 20, gst: 23.81 });
    expect(r.cancelled).toEqual({ count: 1, total: 300 });
    expect(r.received).toEqual([
      { method: "cash", amount: 500, count: 1 },
      { method: "upi", amount: 400, count: 1 },
      { method: "card", amount: 200, count: 1 },
    ]);
    expect(r.receivedTotal).toBe(1100);
    expect(r.paidNoEntry).toEqual([{ method: "upi", amount: 250, count: 1 }]);
    expect(r.voided).toHaveLength(1);
    expect(r.dues).toEqual([{ order_ref: "B", name: "", phone: "", total: 1000, paid: 400, due: 600 }]);
    expect(buildDailyCloseHtml(r, { date: "2026-12-13", outlet: "Main" })).toContain("Total received");
  });
});

describe("SAC summary", () => {
  const inv = (o: Partial<OrderRow>) => order({ ...o, attributes: { invoice_no: "INV/26-27/1", ...o.attributes } });
  it("puts menu bills under 996331, splits one rate across SACs exactly, flags guesses", () => {
    const s = buildSacSummary([
      inv({ id: "m", attributes: { gst: { cgst_rate: 2.5, taxable: 1000, cgst: 25, sgst: 25 } }, order_items: [{ id: "1", item_name: "Thali", variant_label: null, diet: "veg", unit_price: 1050, quantity: 1, line_total: 1050 }] }),
      inv({ id: "x", order_type: "custom", attributes: { buyer: { name: "Acme", gstin: "19ABCDE1234F1Z5" }, gst: { taxable: 300, cgst: 7.5, sgst: 7.5, rates: [{ rate: 5, amount: 0, taxable: 300, cgst: 7.5, sgst: 7.5 }] } },
        order_items: [
          { id: "1", item_name: "Room", variant_label: null, diet: null, unit_price: 200, quantity: 1, line_total: 200, sac: "996311" },
          { id: "2", item_name: "Food", variant_label: null, diet: null, unit_price: 100, quantity: 1, line_total: 100, sac: "996331" },
        ] }),
      inv({ id: "y", order_type: "custom", attributes: { invoice_no: "INV/26-27/9", gst: { taxable: 200, cgst: 11.5, sgst: 11.5, rates: [{ rate: 5, amount: 0, taxable: 100, cgst: 2.5, sgst: 2.5 }, { rate: 18, amount: 0, taxable: 100, cgst: 9, sgst: 9 }] } },
        order_items: [
          { id: "1", item_name: "A", variant_label: null, diet: null, unit_price: 100, quantity: 1, line_total: 100, sac: "996331" },
          { id: "2", item_name: "B", variant_label: null, diet: null, unit_price: 100, quantity: 1, line_total: 100, sac: "998596" },
        ] }),
      inv({ id: "z", status: "cancelled", attributes: { gst: { cgst_rate: 2.5, taxable: 50, cgst: 1.25, sgst: 1.25 } } }),
    ]);
    expect(s.rows.map((r) => [r.kind, r.sac, r.rate, r.taxable, r.cgst])).toEqual([
      ["B2B", "996311", 5, 200, 5],
      ["B2B", "996331", 5, 100, 2.5],
      ["B2C", "996331", 5, 1000, 25],
    ]);
    expect(s.totals.taxable).toBe(1300);
    expect(s.review).toEqual([{ invoice_no: "INV/26-27/9", reason: "Several SAC codes at different GST rates on one bill" }]);
  });
});

describe("kitchen ticket", () => {
  it("shows items, table and notes but no prices", () => {
    const html = buildKotHtml(
      order({ order_type: "dine-in", notes: "No onion", total: 999, attributes: { table: "7" }, order_items: [{ id: "1", item_name: "Paneer <Tikka>", variant_label: "Full", diet: "veg", unit_price: 300, quantity: 2, line_total: 600 }] })
    );
    expect(html).toContain("TABLE 7");
    expect(html).toContain("Paneer &lt;Tikka&gt;");
    expect(html).toContain("No onion");
    expect(html).not.toContain("999");
    expect(html).not.toContain("600");
  });
});
