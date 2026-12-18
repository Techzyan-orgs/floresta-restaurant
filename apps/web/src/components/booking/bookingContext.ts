"use client";

import { createContext, useContext } from "react";

/**
 * The booking context lives in its own module (no component imports), so editing
 * ReservationModal during development doesn't re-create the context and leave
 * already-mounted buttons pointing at a stale one.
 */
export interface BookingContextValue {
  /** Opens the reservation modal, optionally pre-selecting an occasion and a date ("YYYY-MM-DD") */
  openBooking: (occasion?: string, date?: string) => void;
}

export const BookingContext = createContext<BookingContextValue | null>(null);

export function useBooking(): BookingContextValue {
  const ctx = useContext(BookingContext);
  if (!ctx) throw new Error("useBooking must be used inside <BookingProvider>");
  return ctx;
}
