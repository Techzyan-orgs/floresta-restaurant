import { offerWindow, type OfferSchedule } from "@shared/lib/offerSchedule";

/** The parts of the active offer the order tray needs to estimate a coupon. */
export interface CouponOffer {
  couponCode?: string;
  discountType: "percentage" | "flat" | "none";
  discountValue: number;
  maxDiscount?: number;
  minOrder?: number;
  startsAt: string;
  endsAt: string;
  schedule: OfferSchedule;
  /** The offer has no code and the database applies it by itself (contract 1.17.0, migration 0022) */
  autoApply?: boolean;
}

/** The offer's own discount on a subtotal: percentage rounded to the paisa, capped by max_discount and the subtotal. */
function discountOn(offer: CouponOffer, subtotal: number): number {
  let discount =
    offer.discountType === "percentage"
      ? Math.round(subtotal * offer.discountValue) / 100
      : offer.discountType === "flat"
        ? offer.discountValue
        : 0;
  if (offer.maxDiscount != null) discount = Math.min(discount, offer.maxDiscount);
  return Math.max(0, Math.min(discount, subtotal));
}

const runningAt = (offer: CouponOffer, now: number) =>
  !!offerWindow(offer.schedule, Date.parse(offer.startsAt), Date.parse(offer.endsAt), now)?.open;

/**
 * The automatic (no-code) offer's discount on this subtotal at `now`, as api.place_order_v1
 * applies it when no coupon is typed; null when there is none, it isn't running, or the
 * subtotal is below its minimum.
 */
export function estimateAutoDiscount(offer: CouponOffer | null | undefined, subtotal: number, now: number): number | null {
  if (!offer?.autoApply || offer.discountType === "none" || !runningAt(offer, now)) return null;
  if (offer.minOrder && subtotal < offer.minOrder) return null;
  return discountOn(offer, subtotal);
}

/**
 * The percentage to show off each dish's price right now: only for a running automatic
 * percentage offer with no minimum order and no cap, where every dish really costs that
 * much less. Otherwise null (a flat, capped or minimum-order offer is shown in the tray).
 */
export function dishPercentOff(offer: CouponOffer | null | undefined, now: number): number | null {
  if (!offer?.autoApply || offer.discountType !== "percentage" || offer.discountValue <= 0) return null;
  if (offer.minOrder || offer.maxDiscount != null || !runningAt(offer, now)) return null;
  return offer.discountValue;
}

/** A price with `pct`% off, to the paisa. */
export const priceAfter = (price: number, pct: number) => Math.round(price * (100 - pct)) / 100;

/**
 * The discount a typed coupon will most likely give, using the same arithmetic as
 * api.place_order_v1: percentage rounded to the paisa, capped by max_discount and by
 * the subtotal. Returns null when the code isn't the active offer's code, the offer
 * isn't running at `now`, or the subtotal is below its minimum; the tray then shows
 * the total "before coupon". The database still decides the real discount.
 */
export function estimateCouponDiscount(offer: CouponOffer | null | undefined, code: string, subtotal: number, now: number): number | null {
  const typed = code.trim().toUpperCase();
  if (!offer?.couponCode || !typed || typed !== offer.couponCode.toUpperCase()) return null;
  if (!runningAt(offer, now)) return null;
  if (offer.minOrder && subtotal < offer.minOrder) return null;
  return discountOn(offer, subtotal);
}

/** CGST 2.5% + SGST 2.5% on the taxable amount, each half rounded to the paisa (as the database does). */
export function webGstOn(taxable: number): number {
  return (2 * Math.round(taxable * 2.5)) / 100;
}

/**
 * The 5% GST already inside a tax-inclusive amount (CGST = SGST, each rounded to the
 * paisa), as private.gst_split does (migration 0023). ₹300 → ₹14.28.
 */
export function webGstIncluded(amount: number): number {
  return (2 * Math.round((amount * 500) / 210)) / 100;
}
