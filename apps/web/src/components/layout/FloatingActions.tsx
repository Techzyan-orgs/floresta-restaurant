"use client";

import { Calendar, Phone, Utensils } from "lucide-react";
import Link from "next/link";
import { site } from "@shared/config/site";
import { useBooking } from "@/components/booking/bookingContext";
import { WhatsAppIcon } from "@shared/components/ui/WhatsAppIcon";

const item = "flex flex-col items-center justify-center rounded-xl px-1 py-2 text-xs font-bold transition active:scale-95";

/** Mirrors Spicy Garden's FloatingActions (mobile only): Call, WhatsApp, Menu, Book. */
export function FloatingActions() {
  const { openBooking } = useBooking();
  return (
    <nav
      aria-label="Quick actions"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas/95 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-overlay backdrop-blur-lg sm:hidden"
    >
      <div className="grid grid-cols-4 gap-1.5 text-center">
        <a href={`tel:${site.contact.phoneE164}`} className={`${item} text-ink-muted hover:bg-surface-2`}>
          <Phone className="mb-0.5 size-4 text-brand-text" aria-hidden /> Call
        </a>
        <a
          href={`https://wa.me/${site.contact.whatsappE164}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`${item} text-success-ink hover:bg-success-soft`}
        >
          <WhatsAppIcon className="mb-0.5 size-4" brand /> WhatsApp
        </a>
        <Link href="/#menu" className={`${item} text-ink-muted hover:bg-surface-2`}>
          <Utensils className="mb-0.5 size-4 text-accent-text" aria-hidden /> Menu
        </Link>
        <button type="button" onClick={() => openBooking()} className={`${item} bg-brand text-on-brand shadow-card hover:bg-brand-hover`}>
          <Calendar className="mb-0.5 size-4" aria-hidden /> Book
        </button>
      </div>
    </nav>
  );
}
