"use client";

import { Flame, Minus, Plus } from "lucide-react";
import { dietsOf, type MenuItem } from "@/data/menu/types";
import { useCart } from "@/components/cart/CartProvider";
import { DietMarks } from "@shared/components/ui/DietMark";
import Image from "next/image";
import { flyLeaf } from "@/lib/flyLeaf";
import { cn } from "@shared/lib/format";
import { OfferPrice } from "@/components/offers/OfferProvider";

/** Mirrors Spicy Garden's DishCard (DESIGN_SYSTEM §9.11). */
export function DishCard({ item, onAddWithOptions }: { item: MenuItem; index?: number; onAddWithOptions: (item: MenuItem) => void }) {
  const { lines, add, setQuantity } = useCart();
  const hasOptions = !!item.variants?.length;
  const totalInCart = lines.filter((l) => l.itemId === item.id).reduce((n, l) => n + l.quantity, 0);
  const single = !hasOptions ? lines.find((l) => l.key === item.id) : undefined;
  const singleQty = single?.quantity ?? 0;

  return (
    <div
      className={cn(
        "group flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 shadow-card transition sm:p-5",
        item.available ? "hover:border-brand/40 hover:shadow-raised" : "bg-surface-2/60 opacity-75"
      )}
    >
      <div>
        {/* Dish photo banner: only when the dish has a photo (Spicy Garden behaviour, no placeholder) */}
        {item.imageUrl && (
          <div className="relative mb-3.5 h-40 w-full shrink-0 overflow-hidden rounded-xl border border-line sm:h-44">
            <Image
              src={item.imageUrl}
              alt={`${item.name}, a delicious dish at Floresta forest cafe in Kolkata`}
              fill
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              className={cn("object-cover transition duration-300 motion-safe:group-hover:scale-105", !item.available && "grayscale")}
            />
          </div>
        )}

        {/* Tags & dietary indicator */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <DietMarks diets={dietsOf(item)} />
            {item.badges?.includes("bestseller") && (
              <span className="rounded-full bg-honey-chip px-2 py-0.5 text-xs font-bold text-honey-chip-ink">Bestseller</span>
            )}
            {item.badges?.includes("chefs-pick") && (
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-bold text-accent-soft-ink">Floresta special</span>
            )}
            {item.badges?.includes("new") && (
              <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-bold text-brand-soft-ink">New</span>
            )}
            {!item.available && (
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-bold text-ink-muted">Sold out</span>
            )}
          </div>
          {item.badges?.includes("spicy") && (
            <span className="flex items-center gap-0.5 text-xs font-medium text-accent-text">
              <Flame className="size-3.5" aria-hidden /> Spicy
            </span>
          )}
        </div>

        <h4 className="font-display text-base font-bold text-ink transition group-hover:text-brand-text sm:text-lg">{item.name}</h4>
        {item.portion && <p className="mt-0.5 text-xs font-semibold text-brand-text">{item.portion}</p>}
        {item.description && <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-ink-muted">{item.description}</p>}
        {!!item.tags?.length && (
          <p className="mt-1.5 text-xs text-ink-subtle">{item.tags.map((t) => t[0].toUpperCase() + t.slice(1)).join(" · ")}</p>
        )}
      </div>

      {/* Price & add action */}
      <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
        <div className="flex items-baseline gap-1">
          {hasOptions && <span className="text-xs text-ink-subtle">from</span>}
          <OfferPrice amount={item.price} className="text-xl font-extrabold tabular-nums text-ink" wasClassName="text-ink-subtle" />
        </div>

        {!item.available ? (
          <span className="cursor-not-allowed rounded-xl border border-line bg-surface-2 px-3 py-1.5 text-xs font-semibold text-ink-subtle">Unavailable</span>
        ) : hasOptions ? (
          <button
            type="button"
            onClick={() => onAddWithOptions(item)}
            className={cn(
              "flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold transition active:scale-95",
              totalInCart > 0
                ? "bg-brand text-on-brand shadow-card hover:bg-brand-hover"
                : "border border-brand/30 bg-brand-soft text-brand-soft-ink hover:bg-brand-soft/70"
            )}
          >
            <Plus className="size-3.5" aria-hidden />
            {totalInCart > 0 ? `Added (${totalInCart}) +` : "Add"}
          </button>
        ) : singleQty > 0 ? (
          <div className="flex items-center gap-1 rounded-xl border border-brand/40 bg-brand-soft p-0.5">
            <button
              type="button"
              onClick={() => setQuantity(item.id, singleQty - 1)}
              aria-label={singleQty === 1 ? `Remove ${item.name}` : `Remove one ${item.name}`}
              className="flex size-8 items-center justify-center rounded-lg bg-surface text-brand-soft-ink transition hover:bg-brand-soft"
            >
              <Minus className="size-3.5" aria-hidden />
            </button>
            <span className="min-w-6 px-1 text-center text-sm font-extrabold tabular-nums text-brand-soft-ink" aria-live="polite">
              {singleQty}
            </span>
            <button
              type="button"
              onClick={() => setQuantity(item.id, singleQty + 1)}
              aria-label={`Add one ${item.name}`}
              className="flex size-8 items-center justify-center rounded-lg bg-brand text-on-brand transition hover:bg-brand-hover"
            >
              <Plus className="size-3.5" aria-hidden />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              flyLeaf(e.currentTarget);
              add({ key: item.id, itemId: item.id, name: item.name, diet: item.diet, unitPrice: item.price });
            }}
            aria-label={`Add ${item.name} to your order`}
            className="flex items-center gap-1.5 rounded-xl border border-brand/30 bg-brand-soft px-3 py-2 text-sm font-bold text-brand-soft-ink transition hover:bg-brand-soft/70 active:scale-95"
          >
            <Plus className="size-3.5" aria-hidden /> Add
          </button>
        )}
      </div>
    </div>
  );
}
