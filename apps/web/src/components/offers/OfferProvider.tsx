"use client";

import { createContext, useContext, type ReactNode } from "react";
import { dishPercentOff, estimateAutoDiscount, priceAfter, type CouponOffer } from "@/lib/couponEstimate";
import { useMinuteClock } from "@/lib/useMinuteClock";
import { cn, formatINR } from "@shared/lib/format";

const OfferContext = createContext<CouponOffer | null>(null);

/** The storefront's current offer, for prices shown across the page. */
export function OfferProvider({ offer, children }: { offer: CouponOffer | null; children: ReactNode }) {
  return <OfferContext.Provider value={offer}>{children}</OfferContext.Provider>;
}

/** The offer in effect (null if none). */
export const useOffer = () => useContext(OfferContext);

/**
 * The percentage off every dish right now (see dishPercentOff), or null. Uses the
 * browser clock, so it is null while the cached page renders and hydrates.
 */
export function useDishPercentOff(): number | null {
  const offer = useOffer();
  const minute = useMinuteClock();
  return minute === null ? null : dishPercentOff(offer, minute * 60_000);
}

/** The automatic offer's discount on this subtotal right now, or null. */
export function useAutoDiscount(subtotal: number): number | null {
  const offer = useOffer();
  const minute = useMinuteClock();
  return minute === null ? null : estimateAutoDiscount(offer, subtotal, minute * 60_000);
}

/**
 * A dish price: the offer price with the full price struck through beside it while an
 * automatic percentage offer runs; otherwise just the price.
 */
export function OfferPrice({ amount, className, wasClassName }: { amount: number; className?: string; wasClassName?: string }) {
  const pct = useDishPercentOff();
  if (pct === null) return <span className={className}>{formatINR(amount)}</span>;
  return (
    <span className="inline-flex flex-wrap items-baseline" style={{ columnGap: "0.4em" }}>
      <span className={className}>
        <span className="sr-only">Offer price </span>
        {formatINR(priceAfter(amount, pct))}
      </span>
      <s className={cn("text-xs font-medium tabular-nums opacity-70", wasClassName)}>
        <span className="sr-only">was </span>
        {formatINR(amount)}
      </s>
    </span>
  );
}
