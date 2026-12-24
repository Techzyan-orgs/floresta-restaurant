import { describe, expect, it } from "vitest";
import { chargeLabel, counterTotals, customTotals, gstSplit, gstState, isGstin, roomGstRate } from "@/lib/admin/billing";
import { buildBillHtml, buildCreditNoteHtml } from "@/lib/admin/bill";
import { orderTypeLabel, paymentProgress, type OrderRow } from "@/lib/admin/types";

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

  it("prints a UPI QR for the amount due only on an unpaid bill with a UPI ID", () => {
    const html = buildBillHtml(order, { upiVpa: "floresta@okaxis" });
    expect(html).toContain("Scan to pay");
    expect(html).toContain("UPI payment QR");
    expect(html).toContain("floresta@okaxis");
    expect(buildBillHtml(order)).not.toContain("Scan to pay");
    expect(buildBillHtml({ ...order, payment_status: "paid" }, { upiVpa: "floresta@okaxis" })).not.toContain("Scan to pay");
    expect(buildBillHtml({ ...order, status: "cancelled" }, { upiVpa: "floresta@okaxis" })).not.toContain("Scan to pay");
  });
});

describe("tax-inclusive GST (migration 0023)", () => {
  it("works 5% out of the price: ₹300 stays ₹300", () => {
    expect(gstSplit(300, 5, true)).toEqual({ taxable: 285.72, cgst: 7.14, sgst: 7.14, tax: 14.28, gross: 300 });
  });

  it("adds it on top when prices exclude GST, as before", () => {
    expect(gstSplit(950, 5, false)).toEqual({ taxable: 950, cgst: 23.75, sgst: 23.75, tax: 47.5, gross: 997.5 });
  });

  it("counter order with GST shown: the total does not change", () => {
    const t = counterTotals({ subtotal: 300, discount: 0, charges: [], gst: true, cafeTax: noTax, gstInclusive: true });
    expect(t).toMatchObject({ taxable: 285.72, cgst: 7.14, tax: 14.28, total: 300 });
  });

  it("custom order: one GST split per rate, inclusive total is the sum of the lines", () => {
    const t = customTotals(
      [
        { description: "Room", quantity: 2, unitPrice: 2500, gstRate: 12 },
        { description: "Dinner", quantity: 1, unitPrice: 300, gstRate: 5 },
      ],
      true
    );
    expect(t.total).toBe(5300);
    expect(t.rates.map((r) => r.rate)).toEqual([5, 12]);
    expect(t.rates[1]).toMatchObject({ amount: 5000, cgst: 267.86, sgst: 267.86 });
  });
});

describe("payments (migration 0023)", () => {
  const base = { total: 1000, payment_status: "unpaid" as const, attributes: {} };
  it("part paid", () => {
    expect(paymentProgress({ ...base, attributes: { amount_paid: 400 } })).toEqual({ total: 1000, paid: 400, due: 600, partial: true });
  });
  it("marked paid without amounts counts as paid in full", () => {
    expect(paymentProgress({ ...base, payment_status: "paid" })).toMatchObject({ paid: 1000, due: 0, partial: false });
  });
});

describe("bill for a custom, tax-inclusive, part-paid order", () => {
  const custom = {
    ...order,
    order_type: "custom",
    subtotal: 5300,
    discount_amount: 0,
    tax_amount: 550,
    total: 5300,
    attributes: {
      custom: { category: "Guest House", fields: [{ label: "Room", value: "102" }] },
      amount_paid: 1000,
      gst: {
        taxable: 4750,
        cgst: 275,
        sgst: 275,
        inclusive: true,
        rates: [
          { rate: 5, amount: 300, taxable: 285.72, cgst: 7.14, sgst: 7.14 },
          { rate: 12, amount: 5000, taxable: 4464.28, cgst: 267.86, sgst: 267.86 },
        ],
      },
    },
    order_items: [{ id: "r", item_name: "Deluxe room", variant_label: null, diet: null, unit_price: 2500, quantity: 2, line_total: 5000 }],
  } as OrderRow;

  it("is a plain bill until Generate bill issues a number", () => {
    const html = buildBillHtml(custom);
    expect(html).toContain("<b>Bill</b> FL-12");
    expect(html).not.toContain("Tax invoice No.");
    expect(html).toContain("Guest House");
    expect(html).toContain("Room: 102");
    expect(html).toContain("CGST @ 6% (incl.)");
    expect(html).toContain("CGST @ 2.5% (incl.)");
    expect(html).toContain("Balance due");
    expect(html).toContain("PART PAID");
    expect(html).toContain("Prices include GST.");
    expect(orderTypeLabel(custom)).toBe("Guest House");
  });

  it("shows the tax-invoice number and date once issued", () => {
    const html = buildBillHtml({ ...custom, attributes: { ...custom.attributes, invoice_no: "INV/26-27/00007", invoice_at: "2026-12-24T15:00:00.000Z" } });
    expect(html).toContain("Tax invoice No.</b> INV/26-27/00007");
    expect(html).toContain("Date:");
    expect(html).toContain("TAX INVOICE");
    expect(html).toContain("Place of supply: 19-West Bengal");
    expect(html).toContain("Reverse charge: No");
    expect(html).toContain("Computer-generated tax invoice.");
  });

  const issued = { ...custom, attributes: { ...custom.attributes, invoice_no: "INV/26-27/00007", invoice_at: "2026-12-24T15:00:00.000Z" } } as OrderRow;

  it("prints the business customer and the SAC code of each line (0025)", () => {
    const html = buildBillHtml({
      ...issued,
      attributes: { ...issued.attributes, buyer: { name: "Acme Travels", gstin: "19ABCDE1234F1Z5", address: "Park Street" } },
      order_items: [{ ...custom.order_items![0], sac: "996311" }],
    });
    expect(html).toContain("<b>Billed to:</b> Acme Travels");
    expect(html).toContain("GSTIN: 19ABCDE1234F1Z5");
    expect(html).toContain("SAC 996311");
    expect(html).not.toContain("Restaurant service");
  });

  it("is a bill of supply when no line carries tax (Rule 49)", () => {
    const html = buildBillHtml({
      ...issued,
      tax_amount: 0,
      total: 900,
      attributes: { ...issued.attributes, amount_paid: undefined, gst: { taxable: 900, cgst: 0, sgst: 0, rates: [{ rate: 0, amount: 900, taxable: 900, cgst: 0, sgst: 0 }] } },
    });
    expect(html).toContain("BILL OF SUPPLY");
    expect(html).toContain("Bill of supply No.</b> INV/26-27/00007");
    expect(html).not.toContain("Reverse charge");
  });

  it("prints a credit note against the invoice", () => {
    const html = buildCreditNoteHtml(issued, {
      id: "c",
      note_no: "CN/26-27/00001",
      invoice_no: "INV/26-27/00007",
      reason: "Early check-out",
      amount: 1060,
      gst: { taxable: 950, cgst: 55, sgst: 55, rates: [{ rate: 12, taxable: 892.86, cgst: 53.57, sgst: 53.57 }, { rate: 5, taxable: 57.14, cgst: 1.43, sgst: 1.43 }] },
      created_by_name: "Ria",
      created_at: "2026-12-26T10:00:00.000Z",
    });
    expect(html).toContain("CREDIT NOTE");
    expect(html).toContain("Credit note No.</b> CN/26-27/00001");
    expect(html).toContain("Against invoice INV/26-27/00007");
    expect(html).toContain("Reason: Early check-out");
    expect(html).toContain("CGST @ 6%");
    expect(html).toContain("Total credit");
  });
});

describe("GST helpers (0025)", () => {
  it("checks GSTIN format and finds the state", () => {
    expect(isGstin("19abcde1234f1z5")).toBe(true);
    expect(isGstin("19ABCDE1234")).toBe(false);
    expect(gstState("19AWRPS9542G3ZL")).toBe("19-West Bengal");
  });
  it("suggests room rates by tariff", () => {
    expect(roomGstRate(2500)).toBe(5);
    expect(roomGstRate(7500)).toBe(5);
    expect(roomGstRate(9000)).toBe(18);
  });
});
