import { describe, expect, it } from "vitest";
import { analyticsFromSummary, analyticsStats, summarizeOrders, type AnalyticsOrder, type AnalyticsSummary } from "@/lib/admin/analyticsStats";
import { buildBillHtml, buildCreditNoteHtml } from "@/lib/admin/bill";
import type { CreditNoteRow, OrderRow } from "@/lib/admin/types";
import { photoPath, unusedPhotos } from "@/lib/server/photoSweep";

const o = (id: string, created_at: string, over: Partial<AnalyticsOrder> = {}, items: AnalyticsOrder["order_items"] = []): AnalyticsOrder =>
  ({ id, status: "completed", order_type: "takeaway", payment_mode: "cash", payment_status: "paid", total: 100, discount_amount: 0, created_at, order_items: items, ...over }) as AnalyticsOrder;

const orders: AnalyticsOrder[] = [
  o("1", "2026-12-01T03:00:00.000Z", { total: 300, discount_amount: 20 }, [{ item_name: "Thali", quantity: 2, line_total: 300 }]),
  o("2", "2026-12-01T20:00:00.000Z", { order_type: "delivery", payment_mode: "upi" }, [{ item_name: "Lassi", quantity: 1, line_total: 100 }]), // 2 Dec in India
  o("3", "2026-12-02T05:00:00.000Z", { status: "cancelled" }, [{ item_name: "Thali", quantity: 9, line_total: 1350 }]),
  o("4", "2026-12-02T06:00:00.000Z", { payment_status: "refunded" }),
  o("5", "2026-12-03T06:00:00.000Z", { status: "preparing", total: 250 }),
  o("6", "2026-12-03T07:00:00.000Z", { total: 150 }, [{ item_name: "Lassi", quantity: 3, line_total: 150 }]),
];

describe("analytics: database summary and portal calculation agree", () => {
  it("summarizes like the page always did", () => {
    const s = analyticsStats(orders, "2026-12-01", "2026-12-03");
    expect(s).toMatchObject({ revenue: 550, discounts: 20, count: 3, cancelled: 1, refunded: 1, openCount: 1, openValue: 250, monthly: false });
    expect(s.days.map((d) => [d.key, d.revenue, d.orders])).toEqual([
      ["2026-12-01", 300, 1],
      ["2026-12-02", 100, 1],
      ["2026-12-03", 150, 1],
    ]);
    expect(s.top).toEqual([
      { name: "Lassi", qty: 4, revenue: 250 },
      { name: "Thali", qty: 2, revenue: 300 },
    ]);
    expect(s.types).toEqual([["takeaway", 2], ["delivery", 1]]);
    expect(s.aov).toBeCloseTo(550 / 3);
  });

  it("gives the same figures from the database's summary (numbers as strings too)", () => {
    const fromDb = {
      first_at: "2026-12-01T03:00:00+00:00",
      revenue: "550.00",
      discounts: "20.00",
      count: 3,
      cancelled: 1,
      refunded: 1,
      open_count: 1,
      open_value: "250.00",
      days: [
        { day: "2026-12-01", revenue: "300.00", orders: 1 },
        { day: "2026-12-02", revenue: "100.00", orders: 1 },
        { day: "2026-12-03", revenue: "150.00", orders: 1 },
      ],
      top: [
        { name: "Lassi", qty: 4, revenue: "250.00" },
        { name: "Thali", qty: 2, revenue: "300.00" },
      ],
      types: [["takeaway", 2], ["delivery", 1]],
      payments: [["cash", 2], ["upi", 1]],
    } as unknown as AnalyticsSummary;
    expect(analyticsFromSummary(fromDb, "2026-12-01", "2026-12-03")).toEqual(analyticsStats(orders, "2026-12-01", "2026-12-03"));
    // "All time" starts at the first order, whichever way the totals were made
    expect(analyticsFromSummary(fromDb, null, "2026-12-03").days.length).toBe(3);
    expect(analyticsFromSummary(summarizeOrders(orders), null, "2026-12-03")).toEqual(analyticsFromSummary(fromDb, null, "2026-12-03"));
  });

  it("an empty period", () => {
    const s = analyticsFromSummary(summarizeOrders([]), null, "2026-12-03");
    expect(s).toMatchObject({ revenue: 0, count: 0, aov: 0, maxDay: 1, top: [] });
    expect(s.days.map((d) => d.key)).toEqual(["2026-12-03"]);
  });
});

describe("photo cleanup", () => {
  const folder = "0a000000-0000-4000-8000-000000000001";
  const now = Date.UTC(2026, 11, 13, 12);
  const old = new Date(now - 3 * 86_400_000).toISOString();
  const fresh = new Date(now - 3_600_000).toISOString();

  it("reads the stored path from a photo URL", () => {
    expect(photoPath(`https://x.supabase.co/storage/v1/object/public/menu-images/${folder}/thali-1.webp`)).toBe(`${folder}/thali-1.webp`);
    expect(photoPath(`https://x.supabase.co/storage/v1/object/public/menu-images/${folder}/a%20b.webp?v=2`)).toBe(`${folder}/a b.webp`);
    expect(photoPath("/images/menu/thali.webp")).toBeNull();
    expect(photoPath(null)).toBeNull();
  });

  it("removes only old files that nothing points to", () => {
    const files = [
      { id: "1", name: "used.webp", created_at: old },
      { id: "2", name: "unused.webp", created_at: old },
      { id: "3", name: "just-uploaded.webp", created_at: fresh },
      { id: null, name: "a-folder", created_at: null },
    ];
    expect(unusedPhotos(files, folder, new Set([`${folder}/used.webp`]), now)).toEqual([`${folder}/unused.webp`]);
  });
});

const bill = {
  id: "1",
  order_ref: "FL-12",
  order_number: 12,
  customer_name: "Asha",
  customer_phone: "0000000000",
  order_type: "dine-in",
  delivery_address: null,
  notes: null,
  status: "ready",
  payment_mode: "cash",
  payment_status: "unpaid",
  subtotal: 1000,
  discount_amount: 0,
  tax_amount: 47.62,
  total: 1000,
  coupon_code: null,
  source: "pos",
  attributes: { invoice_no: "INV/26-27/00042", gst: { cgst_rate: 2.5, sgst_rate: 2.5, taxable: 952.38, cgst: 23.81, sgst: 23.81, inclusive: true } },
  created_at: "2026-12-24T14:30:00.000Z",
  status_updated_at: "2026-12-24T14:30:00.000Z",
  order_items: [{ id: "a", item_name: "Thali", variant_label: null, diet: "veg", unit_price: 500, quantity: 2, line_total: 1000 }],
} as unknown as OrderRow;

describe("bill GSTIN", () => {
  it("prints the outlet's GSTIN when it has one", () => {
    const html = buildBillHtml(bill, { gstin: "27AAPFU0939F1ZV" });
    expect(html).toContain("GSTIN: 27AAPFU0939F1ZV");
    expect(html).toContain("Tax invoice No.</b> INV/26-27/00042");
    expect(html).toContain("Place of supply: 27-");
  });

  it("is never a tax invoice without a valid GSTIN", () => {
    for (const gstin of [null, "", "NOT-A-GSTIN"]) {
      const html = buildBillHtml(bill, { gstin });
      expect(html).not.toMatch(/Tax invoice|TAX INVOICE|Bill of supply|Reverse charge|Place of supply|GSTIN:/);
      expect(html).toContain("Bill No.</b> INV/26-27/00042");
      expect(html).toContain("CGST @ 2.5%");
    }
  });

  it("without a GSTIN from the portal, the site's is used as before", () => {
    expect(buildBillHtml(bill)).toContain("Tax invoice No.</b> INV/26-27/00042");
  });

  it("credit notes print the given GSTIN", () => {
    const note = { id: "n", order_id: "1", note_no: "CN/26-27/00001", invoice_no: "INV/26-27/00042", reason: "x", amount: 100, gst: { taxable: 95.24, cgst: 2.38, sgst: 2.38, rates: [] }, created_at: "2026-12-25T10:00:00.000Z" } as unknown as CreditNoteRow;
    expect(buildCreditNoteHtml(bill, note, { gstin: "27AAPFU0939F1ZV" })).toContain("GSTIN: 27AAPFU0939F1ZV");
    expect(buildCreditNoteHtml(bill, note, { gstin: null })).not.toContain("GSTIN:");
  });
});

describe("custom order bills", () => {
  const custom = (category: string, details?: string, bill_type?: string) =>
    ({
      ...bill,
      order_type: "custom",
      attributes: { custom: { category, fields: [], details, bill_type } },
    }) as unknown as OrderRow;

  it("a guest house room / stay counts nights", () => {
    for (const html of [buildBillHtml(custom("Guest House", undefined, "room"), { gstin: null }), buildBillHtml(custom("Guest House"), { gstin: null })]) {
      expect(html).toContain('<th class="c">Nights</th>');
      expect(html).toContain('<col class="qn">');
    }
  });

  it("a guest house billed as food or other keeps Qty", () => {
    expect(buildBillHtml(custom("Guest House", undefined, "restaurant"), { gstin: null })).toContain('<th class="c">Qty</th>');
    expect(buildBillHtml(custom("Guest House", undefined, "other"), { gstin: null })).toContain('<th class="c">Qty</th>');
  });

  it("other custom orders keep Qty", () => {
    expect(buildBillHtml(custom("Event"), { gstin: null })).toContain('<th class="c">Qty</th>');
  });

  it("prints additional details as written, safely", () => {
    const html = buildBillHtml(custom("Guest House", "Check-in after 2 pm.\nBreakfast <b>included</b>."), { gstin: null });
    expect(html).toContain("Check-in after 2 pm.\nBreakfast &lt;b&gt;included&lt;/b&gt;.");
    expect(buildBillHtml(custom("Guest House"), { gstin: null })).not.toContain("pre-wrap");
  });
});
