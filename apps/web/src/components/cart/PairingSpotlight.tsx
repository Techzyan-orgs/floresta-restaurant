"use client";

import { ArrowRight, Plus, Sparkles, UtensilsCrossed, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { MenuItem } from "@/data/menu/types";
import { DietMark } from "@shared/components/ui/DietMark";
import { formatINR } from "@shared/lib/format";
import { useDishPercentOff } from "@/components/offers/OfferProvider";
import { priceAfter } from "@/lib/couponEstimate";
import { suggestPairings } from "@/lib/pairings";
import { showcasePhoto } from "@/lib/showcasePhoto";
import { useCart } from "./CartProvider";

const MUTE_KEY = "floresta_pairing_muted";
/** Add count at which the card was last put away (accepted, or the tray was opened); survives remounts */
let hiddenAtPulseGlobal = 0;

/**
 * Spicy Garden's SmartUpsellSpotlight, above the minimised tray: after a dish
 * is added, the strongest pairing for the tray ("Raita with your Biriyani")
 * with a one-tap add. "No thanks" or ✕ mutes it for the visit.
 */
export function PairingSpotlight({ menu }: { menu: MenuItem[] }) {
  const { lines, add, addPulse } = useCart();
  const addPulseRef = useRef(addPulse);
  useEffect(() => {
    addPulseRef.current = addPulse;
  }, [addPulse]);
  const mutedStored = useSyncExternalStore(
    () => () => {},
    () => sessionStorage.getItem(MUTE_KEY) === "1",
    () => false
  );
  const [muted, setMuted] = useState(false);
  // Hidden until the next dish is added (after accepting, or once the tray has been opened)
  const [hiddenAtPulse, setHiddenAtPulse] = useState(() => hiddenAtPulseGlobal);
  useEffect(
    () => () => {
      // Unmounts when the tray opens: the shopper has seen the tray's own suggestions
      hiddenAtPulseGlobal = Math.max(hiddenAtPulseGlobal, addPulseRef.current);
    },
    []
  );

  const pct = useDishPercentOff();
  const pick = useMemo(() => suggestPairings(lines, menu, 1)[0] ?? null, [lines, menu]);

  if (!pick || addPulse === 0 || addPulse <= hiddenAtPulse || muted || mutedStored) return null;

  const { item, variant, reason } = pick;
  const diet = variant?.diet ?? item.diet;
  const price = variant?.price ?? item.price;
  const photo = item.imageUrl ?? showcasePhoto(item.name);

  const dismiss = () => {
    setMuted(true);
    try {
      sessionStorage.setItem(MUTE_KEY, "1");
    } catch {
      // fine
    }
  };

  const accept = () => {
    add(
      variant
        ? { key: `${item.id}:${variant.id}`, itemId: item.id, variantId: variant.id, variantLabel: variant.label, name: item.name, diet, unitPrice: price }
        : { key: item.id, itemId: item.id, name: item.name, diet, unitPrice: price }
    );
    hiddenAtPulseGlobal = addPulse + 1;
    setHiddenAtPulse(addPulse + 1);
  };

  return (
    <div
      key={`${item.id}:${variant?.id ?? ""}`}
      role="region"
      aria-label="Suggested pairing"
      className="pointer-events-auto relative mb-3 w-full max-w-lg overflow-hidden rounded-3xl border-2 border-honey-500/60 bg-forest-950/95 p-3.5 text-white shadow-[0_12px_45px_-8px_rgba(217,164,65,0.45)] ring-1 ring-honey-300/30 backdrop-blur-xl motion-safe:animate-sheet-up sm:p-4"
    >
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-36 rounded-full bg-honey-500/15 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-16 -left-16 size-36 rounded-full bg-forest-500/20 blur-3xl" />

      <div className="relative mb-2.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-honey-500/40 bg-honey-500/20 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-honey-300">
          <Sparkles className="size-3.5" aria-hidden /> Complete your feast
        </span>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss suggestion"
          className="rounded-full p-1.5 text-white/60 transition hover:bg-white/10 hover:text-white"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <div className="relative mb-3 flex items-start gap-3">
        <div className="relative size-18 shrink-0 overflow-hidden rounded-2xl border-2 border-honey-500/40 bg-forest-900 shadow-card sm:size-20">
          {photo ? (
            <Image src={photo} alt={item.name} fill sizes="80px" className="object-cover" />
          ) : (
            <span className="flex size-full items-center justify-center bg-gradient-to-tr from-honey-700 to-honey-500">
              <UtensilsCrossed className="size-7 text-honey-100" aria-hidden />
            </span>
          )}
          <span className="absolute left-1 top-1">
            <DietMark diet={diet} size="sm" />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-display text-xs font-bold text-honey-300 sm:text-sm">Goes beautifully with your order</p>
          <p className="truncate font-display text-base font-extrabold leading-snug text-white">
            {item.name}
            {variant && <span className="font-sans text-xs font-semibold text-white/70"> · {variant.label}</span>}
          </p>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/75">{reason}</p>
        </div>
      </div>

      <div className="relative flex items-center gap-2 border-t border-white/10 pt-2.5">
        <button
          type="button"
          onClick={accept}
          className="group/btn relative flex flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-xl bg-gradient-to-r from-honey-500 via-honey-300 to-honey-500 px-4 py-2.5 text-sm font-black text-forest-950 shadow-lg shadow-honey-500/30 transition active:scale-95"
        >
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent motion-safe:animate-shine" />
          <Plus className="size-4 stroke-3" aria-hidden />
          Add to my meal · {formatINR(pct === null ? price : priceAfter(price, pct))}
          <ArrowRight className="size-3.5 transition group-hover/btn:translate-x-1" aria-hidden />
        </button>
        <button
          type="button"
          onClick={dismiss}
          className="whitespace-nowrap rounded-xl px-3 py-2.5 text-xs font-semibold text-white/60 transition hover:bg-white/10 hover:text-white"
        >
          No thanks
        </button>
      </div>
    </div>
  );
}
