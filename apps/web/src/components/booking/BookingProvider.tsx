"use client";

import { useState, type ReactNode } from "react";
import { BookingContext } from "./bookingContext";
import { ReservationModal } from "./ReservationModal";

/** Shared "Book Table" state, like Spicy Garden's page-level onOpenBooking. */
export function BookingProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [occasion, setOccasion] = useState("Table reservation");
  // A new object on every open that names a date, so the form fills it in each time
  const [preset, setPreset] = useState<{ date: string } | null>(null);

  return (
    <BookingContext.Provider
      value={{
        openBooking: (o, date) => {
          if (o) setOccasion(o);
          if (date) setPreset({ date });
          setOpen(true);
        },
      }}
    >
      {children}
      <ReservationModal open={open} occasion={occasion} preset={preset} onOccasionChange={setOccasion} onClose={() => setOpen(false)} />
    </BookingContext.Provider>
  );
}

