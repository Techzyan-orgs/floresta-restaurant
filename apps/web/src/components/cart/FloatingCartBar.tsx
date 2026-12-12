"use client";

import { ArrowRight, ShoppingBag } from "lucide-react";
import type { MenuItem } from "@/data/menu/types";
import { formatINR } from "@shared/lib/format";
import { useAutoDiscount } from "@/components/offers/OfferProvider";
import { useCart } from "./CartProvider";
import { PairingSpotlight } from "./PairingSpotlight";

/** DESIGN_SYSTEM §9.14 — shown once the order has items and the panel is closed. */
export function FloatingCartBar({ menu }: { menu: MenuItem[] }) {
  const { totalItems, subtotal, isOpen, open, addPulse } = useCart();
  // The automatic offer's estimate (the database applies the real one when the order is placed)
  const offerOff = useAutoDiscount(subtotal) ?? 0;
  if (totalItems === 0 || isOpen) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex flex-col items-center px-3 motion-safe:animate-fade-in sm:bottom-6">
      <PairingSpotlight menu={menu} />
      <button
        type="button"
        onClick={open}
        className="pointer-events-auto flex w-full max-w-lg cursor-pointer items-center justify-between gap-3 rounded-2xl bg-deep p-2.5 pl-3 text-on-deep shadow-raised ring-1 ring-white/10 transition hover:ring-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span key={addPulse} className="flex size-10 items-center justify-center rounded-xl bg-accent text-on-accent motion-safe:animate-bump">
            <ShoppingBag className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 text-left">
            <span className="flex items-baseline gap-1.5">
              <span className="text-price">{formatINR(subtotal - offerOff)}</span>
              {offerOff > 0 && <s className="text-xs font-medium tabular-nums text-on-deep/60">{formatINR(subtotal)}</s>}
              <span className="text-xs font-medium text-forest-300">• {totalItems} {totalItems === 1 ? "item" : "items"}</span>
            </span>
            <span className="block truncate text-xs text-on-deep/80">Tap to review tray &amp; delivery details</span>
          </span>
        </span>
        <span className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-surface px-3 text-sm font-semibold text-ink sm:px-4">
          View order <ArrowRight className="size-4" aria-hidden />
        </span>
      </button>
    </div>
  );
}
