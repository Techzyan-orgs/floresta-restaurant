import { describe, expect, it } from "vitest";
import { editTarget } from "@/components/admin/NewOrderModal";
import type { OrderRow } from "@/lib/admin/types";

const opened: OrderRow = {
  id: "o1",
  order_ref: "FL-0001",
  order_number: 1,
  customer_name: "Table 4 guest",
  customer_phone: "0000000000",
  order_type: "dine-in",
  delivery_address: null,
  notes: null,
  status: "pending",
  payment_mode: "cash",
  payment_status: "unpaid",
  subtotal: 120,
  discount_amount: 0,
  tax_amount: 0,
  total: 120,
  coupon_code: null,
  source: "pos",
  attributes: { table: "4", created_by_name: "Staff" },
  created_at: "2026-12-18T12:00:00Z",
  status_updated_at: "2026-12-18T12:00:00Z",
  order_items: [
    { id: "i1", item_id: "roti", variant_id: null, item_name: "Tandoori Roti", variant_label: null, diet: "veg", unit_price: 20, quantity: 6, line_total: 120 },
  ],
  version: 0,
};

describe("editTarget (an open Edit order window vs. the latest copy)", () => {
  it("keeps the opened copy when nothing newer is known", () => {
    expect(editTarget(opened, undefined)).toBe(opened);
    expect(editTarget(opened, { ...opened })).toBe(opened);
  });

  it("moves to the new version when someone else only changed the status", () => {
    const latest = { ...opened, status: "preparing", status_updated_at: "2026-12-18T12:05:00Z", version: 1 };
    const t = editTarget(opened, latest);
    expect(t.version).toBe(1);
    expect(t.order_items).toBe(opened.order_items);
  });

  it("moves to the new version after a payment was recorded", () => {
    const latest = { ...opened, attributes: { ...opened.attributes, amount_paid: 50 }, version: 2 };
    expect(editTarget(opened, latest).version).toBe(2);
  });

  it("keeps the old version when someone else changed the dishes, so the save is refused", () => {
    const latest = {
      ...opened,
      subtotal: 140,
      total: 140,
      order_items: [{ ...opened.order_items![0], quantity: 7, line_total: 140 }],
      version: 1,
    };
    expect(editTarget(opened, latest).version).toBe(0);
  });

  it("keeps the old version when the bill was generated meanwhile", () => {
    const latest = { ...opened, attributes: { ...opened.attributes, invoice_no: "INV/26-27/00001" }, version: 1 };
    expect(editTarget(opened, latest).version).toBe(0);
  });
});
