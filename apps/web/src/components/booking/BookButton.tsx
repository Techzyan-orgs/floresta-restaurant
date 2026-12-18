"use client";

import type { ReactNode } from "react";
import { useBooking } from "./bookingContext";

/** Any button that opens the reservation modal (Spicy Garden's onOpenBooking); `date` fills in the booking date. */
export function BookButton({ occasion, date, className, children }: { occasion?: string; date?: string; className?: string; children: ReactNode }) {
  const { openBooking } = useBooking();
  return (
    <button type="button" onClick={() => openBooking(occasion, date)} className={className}>
      {children}
    </button>
  );
}
