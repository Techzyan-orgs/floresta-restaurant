"use client";

import { ArrowRight, Minus, Plus, Sparkles } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import type { MenuCategory, MenuItem } from "@/data/menu/types";
import { useCart } from "@/components/cart/CartProvider";
import { ForestEdge } from "@/components/forest/ForestEdge";
import { DietMark } from "@shared/components/ui/DietMark";
import { MediaPlaceholder } from "@/components/ui/MediaPlaceholder";
import { flyLeaf } from "@/lib/flyLeaf";
import { cn } from "@shared/lib/format";
import { OfferPrice } from "@/components/offers/OfferProvider";
import { showcasePhoto } from "@/lib/showcasePhoto";

/**
 * Mirrors Spicy Garden's Specialties (DESIGN_SYSTEM §2.3): left header with a
 * "see full menu" link; 3 cards with 16:10 image, badge, description, variant
 * toggle, price and "Add to order" (→ stepper once added).
 */
export function Specialties({ specials, categories, dishCount }: { specials: MenuItem[]; categories: MenuCategory[]; dishCount: number }) {
  if (specials.length === 0) return null;
  return (
    <section id="specialties" className="relative scroll-mt-20 border-t border-line/60 bg-surface-2 py-20">
      <ForestEdge className="text-surface-2" />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-12 flex flex-col justify-between md:flex-row md:items-end">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-soft-ink">
              <Sparkles className="size-3.5" aria-hidden /> Crowd pleasers
            </div>
            <h2 className="font-display text-3xl font-bold text-ink sm:text-4xl">Chef&apos;s signature creations</h2>
            <p className="mt-2 max-w-xl text-sm text-ink-muted">Hand-picked favourites, prepared fresh in our forest kitchen.</p>
          </div>
          <a href="#menu" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-brand-text transition hover:opacity-80 md:mt-0">
            See the full menu with {dishCount} dishes <ArrowRight className="size-4" aria-hidden />
          </a>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {specials.map((item, i) => (
            <SpecialCard key={item.id} item={item} index={i} category={categories.find((c) => c.id === item.categoryId)?.name} />
          ))}
        </div>
      </div>
    </section>
  );
}

function SpecialCard({ item, index, category }: { item: MenuItem; index: number; category?: string }) {
  const { lines, add, setQuantity } = useCart();
  const variants = item.variants ?? [];
  const [variantId, setVariantId] = useState(variants[0]?.id);
  const variant = variants.find((v) => v.id === variantId);
  const key = variant ? `${item.id}:${variant.id}` : item.id;
  const qty = lines.find((l) => l.key === key)?.quantity ?? 0;
  const price = variant?.price ?? item.price;
  const photo = item.imageUrl ?? showcasePhoto(item.name);
  const badge = item.badges?.includes("chefs-pick") ? "Chef's pick" : item.badges?.includes("bestseller") ? "Bestseller" : "Signature";

  return (
    <div className="group flex flex-col justify-between overflow-hidden rounded-3xl border border-line bg-surface shadow-card transition duration-300 hover:shadow-overlay">
      <div>
        <div className="relative aspect-16/10 overflow-hidden">
          {photo ? (
            <Image
              src={photo}
              alt={item.name}
              fill
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              className="object-cover transition duration-500 motion-safe:group-hover:scale-105"
            />
          ) : (
            <MediaPlaceholder tone={index === 0 ? "clay" : "forest"} className="size-full transition duration-500 motion-safe:group-hover:scale-105" />
          )}
          <div className="absolute left-3 top-3 rounded-full bg-surface/90 px-3 py-1 text-xs font-bold text-ink shadow-card backdrop-blur-md">{badge}</div>
          {category && (
            <div className="absolute bottom-3 right-3 rounded-lg bg-black/70 px-2.5 py-1 text-xs font-bold text-honey-300 backdrop-blur-md">{category}</div>
          )}
        </div>

        <div className="p-5">
          <div className="mb-2 flex items-center gap-2">
            <DietMark diet={variant?.diet ?? item.diet} />
            <h3 className="font-display text-lg font-bold text-ink transition group-hover:text-brand-text">{item.name}</h3>
          </div>
          {item.portion && <p className="mb-1 text-xs font-semibold text-brand-text">{item.portion}</p>}
          {item.description && <p className="text-sm leading-relaxed text-ink-muted">{item.description}</p>}

          {variants.length > 0 && (
            <div className="mt-3.5 flex items-center justify-between border-t border-line pt-3">
              <span className="text-xs font-medium text-ink-subtle">Select variant:</span>
              <div className="flex items-center rounded-xl border border-line bg-surface-2 p-0.5 text-xs font-semibold">
                {variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={v.id === variantId}
                    onClick={() => setVariantId(v.id)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 transition",
                      v.id === variantId ? "bg-brand font-bold text-on-brand shadow-card" : "text-ink-muted hover:text-brand-text"
                    )}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between border-t border-line p-5 pt-4">
        <div>
          <span className="text-xs font-semibold uppercase text-ink-subtle">{variant ? `${variant.label} price` : "Price"}</span>
          <p><OfferPrice amount={price} className="text-base font-extrabold tabular-nums text-brand-text" wasClassName="text-ink-subtle" /></p>
        </div>
        {qty > 0 ? (
          <div className="flex items-center gap-1 rounded-xl border border-brand/40 bg-brand-soft p-0.5">
            <button
              type="button"
              onClick={() => setQuantity(key, qty - 1)}
              aria-label={`Remove one ${item.name}`}
              className="flex size-8 items-center justify-center rounded-lg bg-surface text-brand-soft-ink hover:bg-brand-soft"
            >
              <Minus className="size-3.5" aria-hidden />
            </button>
            <span className="min-w-6 px-2 text-center text-sm font-extrabold tabular-nums text-brand-soft-ink">{qty}</span>
            <button
              type="button"
              onClick={() => setQuantity(key, qty + 1)}
              aria-label={`Add one ${item.name}`}
              className="flex size-8 items-center justify-center rounded-lg bg-brand text-on-brand hover:bg-brand-hover"
            >
              <Plus className="size-3.5" aria-hidden />
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={!item.available}
            onClick={(e) => {
              flyLeaf(e.currentTarget);
              add({
                key,
                itemId: item.id,
                variantId: variant?.id,
                name: item.name,
                variantLabel: variant?.label,
                diet: variant?.diet ?? item.diet,
                unitPrice: price,
              });
            }}
            className="flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-sm font-bold text-on-brand shadow-card transition hover:bg-brand-hover active:scale-95 disabled:opacity-50"
          >
            <Plus className="size-3.5" aria-hidden /> Add to order
          </button>
        )}
      </div>
    </div>
  );
}
