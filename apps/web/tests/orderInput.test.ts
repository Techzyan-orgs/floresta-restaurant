import { describe, expect, it } from "vitest";
import { validateOrderInput } from "@/lib/orderInput";
import { indianMobile } from "@shared/lib/phone";

const base = {
  name: "Suman Sengupta",
  phone: "9876543210",
  orderType: "takeaway",
  address: "",
  pincode: "",
  lines: [{ itemId: "chilli-chicken", variantId: null, quantity: 2 }],
  paymentMode: "cash",
  coupon: "",
};

describe("indianMobile", () => {
  it.each([
    ["9876543210", "9876543210"],
    ["+91 98765-43210", "9876543210"],
    ["098765 43210", "9876543210"],
    ["919876543210", "9876543210"],
  ])("accepts %s", (input, out) => expect(indianMobile(input)).toBe(out));

  it.each(["12345", "5876543210", "99876543210123", "", null, undefined])("rejects %s", (input) => expect(indianMobile(input)).toBeNull());
});

describe("validateOrderInput", () => {
  it("accepts a simple takeaway order", () => {
    const r = validateOrderInput(base, null);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toMatchObject({ name: "Suman Sengupta", orderType: "takeaway", address: null, coupon: null });
  });

  it("requires a name, a phone and a known order type", () => {
    expect(validateOrderInput({ ...base, name: " a " }, null)).toMatchObject({ ok: false, code: "INVALID_NAME" });
    expect(validateOrderInput({ ...base, phone: null }, null)).toMatchObject({ ok: false, code: "INVALID_PHONE" });
    expect(validateOrderInput({ ...base, orderType: "drone" }, null)).toMatchObject({ ok: false, code: "INVALID_ORDER_TYPE" });
  });

  it("requires an address and a pincode for delivery, and appends the pincode", () => {
    expect(validateOrderInput({ ...base, orderType: "delivery", address: "EB-6" }, null)).toMatchObject({ code: "ADDRESS_REQUIRED" });
    expect(validateOrderInput({ ...base, orderType: "delivery", address: "EB-6, Baguiati" }, null)).toMatchObject({ code: "PINCODE_REQUIRED" });
    const r = validateOrderInput({ ...base, orderType: "delivery", address: "EB-6, Baguiati", pincode: "700 059" }, null);
    expect(r.ok && r.value.address).toBe("EB-6, Baguiati, PIN 700059");
  });

  it("enforces the delivery area when one is configured", () => {
    const order = { ...base, orderType: "delivery", address: "Salt Lake Sector V", pincode: "700091" };
    expect(validateOrderInput(order, ["700059"])).toMatchObject({ ok: false, code: "OUT_OF_AREA" });
    expect(validateOrderInput(order, ["700059", "700091"]).ok).toBe(true);
  });

  it("refuses input the database would cut off, instead of truncating it", () => {
    expect(validateOrderInput({ ...base, name: "A".repeat(81) }, null)).toMatchObject({ ok: false, code: "INVALID_NAME" });
    expect(validateOrderInput({ ...base, name: "A".repeat(80) }, null).ok).toBe(true);
    expect(validateOrderInput({ ...base, notes: "x".repeat(501) }, null)).toMatchObject({ ok: false, code: "NOTES_TOO_LONG" });
    const notes = validateOrderInput({ ...base, notes: "  less spicy  " }, null);
    expect(notes.ok && notes.value.notes).toBe("less spicy");
    const empty = validateOrderInput({ ...base, notes: "   " }, null);
    expect(empty.ok && empty.value.notes).toBeNull();
  });

  it("keeps the delivery PIN inside the 300 characters the database stores", () => {
    const delivery = { ...base, orderType: "delivery", pincode: "700059" };
    expect(validateOrderInput({ ...delivery, address: "x".repeat(281) }, null)).toMatchObject({ ok: false, code: "ADDRESS_TOO_LONG" });
    const r = validateOrderInput({ ...delivery, address: "x".repeat(280) }, null);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.address!.length).toBeLessThanOrEqual(300);
      expect(r.value.address!.endsWith(", PIN 700059")).toBe(true);
    }
  });

  it("rejects malformed lines, quantities and coupons", () => {
    expect(validateOrderInput({ ...base, lines: [] }, null)).toMatchObject({ code: "EMPTY_ORDER" });
    expect(validateOrderInput({ ...base, lines: "x" }, null)).toMatchObject({ code: "EMPTY_ORDER" });
    expect(validateOrderInput({ ...base, lines: [{ itemId: "../etc", quantity: 1 }] }, null)).toMatchObject({ code: "ITEM_NOT_FOUND" });
    expect(validateOrderInput({ ...base, lines: [{ itemId: "dal", quantity: 0 }] }, null)).toMatchObject({ code: "INVALID_QUANTITY" });
    expect(validateOrderInput({ ...base, lines: [{ itemId: "dal", quantity: 1.5 }] }, null)).toMatchObject({ code: "INVALID_QUANTITY" });
    expect(validateOrderInput({ ...base, lines: Array.from({ length: 51 }, () => ({ itemId: "dal", quantity: 1 })) }, null)).toMatchObject({ code: "TOO_MANY_LINES" });
    expect(validateOrderInput({ ...base, coupon: "50% off!" }, null)).toMatchObject({ code: "INVALID_COUPON" });
    const ok = validateOrderInput({ ...base, coupon: "canopy15" }, null);
    expect(ok.ok && ok.value.coupon).toBe("CANOPY15");
  });
});
