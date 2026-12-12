"use client";

import { Plus, ShoppingBag, Sparkles } from "lucide-react";
import { useState } from "react";
import { dietsOf, type MenuItem } from "@/data/menu/types";
import { useCart } from "@/components/cart/CartProvider";
import { DietMark, DietMarks } from "@shared/components/ui/DietMark";
import { Modal } from "@shared/components/ui/Modal";
import { flyLeaf } from "@/lib/flyLeaf";
import { cn, formatINR } from "@shared/lib/format";
import { OfferPrice } from "@/components/offers/OfferProvider";

/**
 * Option picker — centred modal mirroring Spicy Garden's veg/non-veg
 * preference modal: header with chip, title, price line; option tiles side by
 * side; Cancel / Add to tray / Add & view tray.
 */
export function VariantModal({ item, onClose }: { item: MenuItem | null; onClose: () => void }) {
  return (
    <Modal open={!!item} onClose={onClose} labelledBy="variant-title">
      {item && <Body key={item.id} item={item} onClose={onClose} />}
    </Modal>
  );
}

function Body({ item, onClose }: { item: MenuItem; onClose: () => void }) {
  const { add, open: openTray } = useCart();
  const variants = item.variants ?? [];
  const [selectedId, setSelectedId] = useState(variants[0]?.id);
  const selected = variants.find((v) => v.id === selectedId) ?? variants[0];

  const addSelected = (el: Element | null, thenOpenTray: boolean) => {
    if (!selected) return;
    flyLeaf(el);
    add({
      key: `${item.id}:${selected.id}`,
      itemId: item.id,
      variantId: selected.id,
      name: item.name,
      variantLabel: selected.label,
      diet: selected.diet ?? item.diet,
      unitPrice: selected.price,
    });
    onClose();
    if (thenOpenTray) openTray();
  };

  return (
    <div className="space-y-5 overflow-y-auto p-1 pr-10">
      <div className="flex items-start gap-3.5">
        <div className="leaf-shape flex size-16 shrink-0 items-center justify-center bg-brand-soft text-brand-soft-ink sm:size-20">
          <DietMarks diets={dietsOf(item)} />
        </div>
        <div className="min-w-0 flex-1">
          <span className="mb-1.5 inline-flex items-center gap-1.5 rounded-full bg-honey-chip px-2.5 py-0.5 text-xs font-bold text-honey-chip-ink">
            <Sparkles className="size-3.5" aria-hidden /> Choose your option
          </span>
          <h3 id="variant-title" className="font-display text-xl font-bold text-ink sm:text-2xl">
            {item.name}
          </h3>
          <p className="mt-0.5 text-sm font-semibold text-brand-text">
            {variants.map((v) => `${v.label} ${formatINR(v.price)}`).join(" · ")}
          </p>
          {item.description && <p className="mt-1 text-sm leading-relaxed text-ink-muted">{item.description}</p>}
        </div>
      </div>

      <div role="radiogroup" aria-label={`Options for ${item.name}`} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {variants.map((v) => {
          const checked = v.id === selected?.id;
          return (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => setSelectedId(v.id)}
              className={cn(
                "flex flex-col justify-between rounded-2xl border-2 p-4 text-left transition",
                checked ? "border-brand bg-brand-soft/50 shadow-card" : "border-line bg-surface hover:border-line-strong"
              )}
            >
              <div className="mb-2 flex items-center justify-between">
                <DietMark diet={v.diet ?? item.diet} />
                {checked && <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-on-brand">Selected</span>}
              </div>
              <h4 className="text-sm font-bold text-ink">{v.label}</h4>
              <div className="mt-4 flex items-baseline justify-between border-t border-line pt-2">
                <span className="text-xs uppercase text-ink-subtle">Price</span>
                <OfferPrice amount={v.price} className="text-base font-bold tabular-nums text-ink" wasClassName="text-ink-subtle" />
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col items-center justify-end gap-2.5 pt-2 sm:flex-row">
        <button type="button" onClick={onClose} className="w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-ink-muted transition hover:bg-surface-2 sm:w-auto">
          Cancel
        </button>
        <button
          type="button"
          onClick={(e) => addSelected(e.currentTarget, false)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-brand/30 bg-brand-soft px-4 py-2.5 text-sm font-bold text-brand-soft-ink transition hover:bg-brand-soft/70 sm:w-auto"
        >
          <Plus className="size-4" aria-hidden /> Add to tray
        </button>
        <button
          type="button"
          onClick={(e) => addSelected(e.currentTarget, true)}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-card transition hover:bg-brand-hover active:scale-95 sm:w-auto"
        >
          <ShoppingBag className="size-4" aria-hidden /> Add &amp; view tray
        </button>
      </div>
    </div>
  );
}
