import { describe, expect, it } from "vitest";
import { chargeLabel, counterTotals } from "@/lib/admin/billing";
import { buildBillHtml } from "@/lib/admin/bill";
import type { OrderRow } from "@/lib/admin/types";

const noTax = { rate: 0, included: true };

describe("counterTotals", () => {
  it("adds charges and no tax by default", () => {
    const t = counterTotals({ subtotal: 500, discount: 50, charges: [{ type: "delivery", amount: 40 }, { type: "packaging", amount: 10 }], gst: false, cafeTax: noTax });
    expect(t).toMatchObject({ charges: 50, taxable: 500, tax: 0, total: 500 });
  });

  it("GST: CGST 2.5% + SGST 2.5% on items − discount + charges", () => {
    const t = counterTotals({ subtotal: 1000, discount: 100, charges: [{ type: "delivery", amount: 50 }], gst: true, cafeTax: noTax });
    expect(t).toMatchObject({ taxable: 950, cgst: 23.75, sgst: 23.75, tax: 47.5, total: 997.5 });
  });

  it("ignores empty or negative charge amounts", () => {
    const t = counterTotals({ subtotal: 100, discount: 0, charges: [{ type: "other", label: "x", amount: 0 }, { type: "service", amount: -5 }], gst: false, cafeTax: noTax });
    expect(t.total).toBe(100);
  });

  it("labels", () => {
    expect(chargeLabel({ type: "delivery" })).toBe("Delivery charge");
    expect(chargeLabel({ type: "other", label: " Corkage " })).toBe("Corkage");
  });
});

const order: OrderRow = {
  id: "1",
  order_ref: "FL-12",
  order_number: 12,
  customer_name: "Asha <b>",
  customer_phone: "0000000000",
  order_type: "dine-in",
  delivery_address: null,
  notes: null,
  status: "ready",
  payment_mode: "cash",
  payment_status: "unpaid",
  subtotal: 1000,
  discount_amount: 100,
  tax_amount: 47.5,
  total: 997.5,
  coupon_code: null,
  source: "pos",
  attributes: {
    table: "T4",
    created_by_name: "Rahul",
    invoice_no: "INV/26-27/00042",
    extra_charges: [{ type: "service", label: "Service charge", amount: 50 }],
    gst: { cgst_rate: 2.5, sgst_rate: 2.5, taxable: 950, cgst: 23.75, sgst: 23.75 },
  },
  created_at: "2026-12-24T14:30:00.000Z",
  status_updated_at: "2026-12-24T14:30:00.000Z",
  order_items: [{ id: "a", item_name: "Chicken Biriyani", variant_label: "Full", diet: "nonveg", unit_price: 500, quantity: 2, line_total: 1000 }],
} as OrderRow;

describe("buildBillHtml", () => {
  it("itemises charges and GST, escapes text, marks unpaid", () => {
    const html = buildBillHtml(order);
    expect(html).toContain("Tax invoice No.</b> INV/26-27/00042");
    expect(html).toContain("CGST @ 2.5%");
    expect(html).toContain("SGST @ 2.5%");
    expect(html).toContain("Service charge");
    expect(html).not.toContain("Rahul");
    expect(html).toContain("Asha &lt;b&gt;");
    expect(html).not.toContain("Asha <b>");
    expect(html).toContain("PAYMENT DUE");
    expect(html).not.toContain("0000000000");
  });

  it("no GST lines on a bill made without GST", () => {
    const html = buildBillHtml({ ...order, tax_amount: 0, total: 950, attributes: { ...order.attributes, gst: undefined }, payment_status: "paid" });
    expect(html).not.toContain("CGST");
    expect(html).toContain("PAID · ");
    expect(html).toContain("Prices include applicable taxes.");
  });
});
