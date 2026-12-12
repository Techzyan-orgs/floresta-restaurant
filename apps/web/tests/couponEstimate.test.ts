import { describe, expect, it } from "vitest";
import { dishPercentOff, estimateAutoDiscount, estimateCouponDiscount, priceAfter, webGstOn, type CouponOffer, webGstIncluded } from "@/lib/couponEstimate";

const now = Date.parse("2026-12-10T08:00:00Z");
const offer: CouponOffer = {
  couponCode: "CANOPY15",
  discountType: "percentage",
  discountValue: 15,
  maxDiscount: 200,
  minOrder: 500,
  startsAt: "2026-12-01T00:00:00Z",
  endsAt: "2026-12-31T00:00:00Z",
  schedule: { repeatDays: null, dailyFrom: null, dailyTo: null },
};

describe("estimateCouponDiscount", () => {
  it("applies a running percentage coupon, case-insensitively", () => {
    expect(estimateCouponDiscount(offer, " canopy15 ", 1000, now)).toBe(150);
  });

  it("caps the discount at max_discount and at the subtotal", () => {
    expect(estimateCouponDiscount(offer, "CANOPY15", 2000, now)).toBe(200);
    expect(estimateCouponDiscount({ ...offer, discountType: "flat", discountValue: 900, maxDiscount: undefined, minOrder: undefined }, "CANOPY15", 600, now)).toBe(600);
  });

  it("rounds like the database (to the paisa)", () => {
    expect(estimateCouponDiscount({ ...offer, maxDiscount: undefined, minOrder: undefined }, "CANOPY15", 333.33, now)).toBe(50);
  });

  it("returns null for another code, below the minimum, or outside the offer's dates", () => {
    expect(estimateCouponDiscount(offer, "OTHER", 1000, now)).toBeNull();
    expect(estimateCouponDiscount(offer, "CANOPY15", 400, now)).toBeNull();
    expect(estimateCouponDiscount(offer, "CANOPY15", 1000, Date.parse("2027-01-02T00:00:00Z"))).toBeNull();
    expect(estimateCouponDiscount(null, "CANOPY15", 1000, now)).toBeNull();
  });
});

describe("webGstOn", () => {
  it("is CGST 2.5% + SGST 2.5%, each half rounded to the paisa", () => {
    expect(webGstOn(1000)).toBe(50);
    expect(webGstOn(850)).toBe(42.5);
    expect(webGstOn(333.33)).toBe(16.66);
  });
});

describe("automatic (no-code) offers", () => {
  const auto: CouponOffer = { ...offer, couponCode: undefined, autoApply: true, discountValue: 30, maxDiscount: undefined, minOrder: undefined };

  it("discounts the subtotal without a code while it runs", () => {
    expect(estimateAutoDiscount(auto, 600, now)).toBe(180);
    expect(estimateAutoDiscount(auto, 600, Date.parse("2027-01-02T00:00:00Z"))).toBeNull();
  });

  it("does nothing when the database doesn't apply it, or below the minimum", () => {
    expect(estimateAutoDiscount({ ...auto, autoApply: false }, 600, now)).toBeNull();
    expect(estimateAutoDiscount({ ...auto, minOrder: 1000 }, 600, now)).toBeNull();
  });

  it("shows dish prices off only for an uncapped percentage offer with no minimum", () => {
    expect(dishPercentOff(auto, now)).toBe(30);
    expect(priceAfter(285, 30)).toBe(199.5);
    expect(dishPercentOff({ ...auto, maxDiscount: 100 }, now)).toBeNull();
    expect(dishPercentOff({ ...auto, minOrder: 500 }, now)).toBeNull();
    expect(dishPercentOff({ ...auto, discountType: "flat" }, now)).toBeNull();
    expect(dishPercentOff({ ...auto, autoApply: false }, now)).toBeNull();
  });
});

describe("webGstIncluded (prices include GST, migration 0023)", () => {
  it("matches the database split", () => {
    expect(webGstIncluded(300)).toBe(14.28);
    expect(webGstIncluded(420)).toBe(20);
    expect(webGstIncluded(0)).toBe(0);
  });
});
