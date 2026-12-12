"use client";

import { useState, type ReactNode } from "react";
import { BookingContext } from "./bookingContext";
import { ReservationModal } from "./ReservationModal";

/** Shared "Book Table" state, like Spicy Garden's page-level onOpenBooking. */
export function BookingProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [occasion, setOccasion] = useState("Table reservation");

  return (
    <BookingContext.Provider
      value={{
        openBooking: (o) => {
          if (o) setOccasion(o);
          setOpen(true);
        },
      }}
    >
      {children}
      <ReservationModal open={open} occasion={occasion} onOccasionChange={setOccasion} onClose={() => setOpen(false)} />
    </BookingContext.Provider>
  );
}

