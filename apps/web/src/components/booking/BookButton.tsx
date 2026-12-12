"use client";

import type { ReactNode } from "react";
import { useBooking } from "./bookingContext";

/** Any button that opens the reservation modal (Spicy Garden's onOpenBooking). */
export function BookButton({ occasion, className, children }: { occasion?: string; className?: string; children: ReactNode }) {
  const { openBooking } = useBooking();
  return (
    <button type="button" onClick={() => openBooking(occasion)} className={className}>
      {children}
    </button>
  );
}
