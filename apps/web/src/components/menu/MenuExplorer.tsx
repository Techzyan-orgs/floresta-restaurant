"use client";

import { ChevronDown, ChevronUp, Search, Sparkles, X } from "lucide-react";
import Image from "next/image";
import { useMemo, useState } from "react";
import { dietsOf, type Menu, type MenuItem } from "@/data/menu/types";
import { LeafIcon } from "@/components/forest/leaves";
import { cn, formatINR } from "@shared/lib/format";
import { DishCard } from "./DishCard";
import { VariantModal } from "./VariantModal";
import { DietMark } from "@shared/components/ui/DietMark";

type Diet = "all" | "veg" | "nonveg";

/**
 * Mirrors Spicy Garden's MenuSection body (DESIGN_SYSTEM §9.11): search + diet
 * toggle, category pills with counts, "All" = category accordion cards with
 * Expand/Collapse all, a selected pill = filtered-category view.
 */
export function MenuExplorer({ menu }: { menu: Menu }) {
  const { categories, items } = menu;
  const [active, setActive] = useState<string>("all");
  const [diet, setDiet] = useState<Diet>("all");
  const [query, setQuery] = useState("");
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [pending, setPending] = useState<MenuItem | null>(null);

  const dietMatch = (i: MenuItem) => diet === "all" || dietsOf(i).includes(diet);
  const q = query.trim().toLowerCase();
  const searchMatch = (i: MenuItem) =>
    !q || i.name.toLowerCase().includes(q) || i.description.toLowerCase().includes(q) || !!i.tags?.some((t) => t.includes(q));

  // With "Veg only", categories that have no veg dishes disappear (Spicy Garden behaviour)
  const visibleCategories = useMemo(
    () => categories.filter((c) => diet !== "veg" || items.some((i) => i.categoryId === c.id && dietsOf(i).includes("veg"))),
    [categories, items, diet]
  );

  const matching = (catId: string) => items.filter((i) => i.categoryId === catId && dietMatch(i) && searchMatch(i));
  const countFor = (catId: string | "all") => items.filter((i) => (catId === "all" || i.categoryId === catId) && dietMatch(i)).length;

  const toggle = (id: string) => setOpenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const changeDiet = (d: Diet) => {
    setDiet(d);
    if (d === "veg" && active !== "all" && !items.some((i) => i.categoryId === active && dietsOf(i).includes("veg"))) setActive("all");
  };
  const clearFilters = () => {
    setDiet("all");
    setQuery("");
  };

  const activeCategory = categories.find((c) => c.id === active);
  const filteredCount = active === "all" ? 0 : matching(active).length;

  const pill = (id: string, label: string, count: number) => {
    const isActive = active === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => {
          setActive(id);
          if (id !== "all" && !openIds.includes(id)) setOpenIds((p) => [...p, id]);
        }}
        aria-pressed={isActive}
        className={cn(
          "flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-4 py-2 text-sm font-semibold transition",
          isActive
            ? "border-brand bg-brand text-on-brand shadow-card"
            : "border-line bg-surface text-ink-muted hover:border-brand/50 hover:bg-surface-2"
        )}
      >
        {isActive && <LeafIcon kind="ficus" className="size-3.5 rotate-45" />}
        {label}
        <span className={cn("rounded-full px-1.5 text-xs tabular-nums", isActive ? "bg-black/15" : "bg-surface-2 text-ink-subtle")}>{count}</span>
      </button>
    );
  };

  return (
    <>
      {/* Filters bar */}
      <div className="mb-8 space-y-4">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="relative w-full sm:max-w-md">
            <label htmlFor="menu-search" className="sr-only">
              Search the menu
            </label>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
            <input
              id="menu-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search biryani, kebab, noodles, mocktail..."
              className="w-full rounded-xl border border-line-strong bg-surface-2 py-2.5 pl-10 pr-10 text-base text-ink sm:text-sm placeholder:text-ink-subtle focus:border-brand focus:outline-none focus:ring-2 focus:ring-ring/30"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-ink-subtle hover:text-ink"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </div>

          <div className="flex items-center justify-center self-stretch rounded-xl border border-line bg-surface-2 p-1 text-sm font-semibold sm:self-auto">
            <button
              type="button"
              aria-pressed={diet === "all"}
              onClick={() => changeDiet("all")}
              className={cn("rounded-lg px-3 py-1.5 transition", diet === "all" ? "bg-surface text-ink shadow-card" : "text-ink-muted hover:text-ink")}
            >
              All ({items.length})
            </button>
            <button
              type="button"
              aria-pressed={diet === "veg"}
              onClick={() => changeDiet("veg")}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition",
                diet === "veg" ? "bg-success text-surface shadow-card" : "text-ink-muted hover:text-success-ink"
              )}
            >
              <DietMark diet="veg" size="sm" label={null} /> Veg only
            </button>
            <button
              type="button"
              aria-pressed={diet === "nonveg"}
              onClick={() => changeDiet("nonveg")}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition",
                diet === "nonveg" ? "bg-nonveg text-surface shadow-card" : "text-ink-muted hover:text-ink"
              )}
            >
              <DietMark diet="nonveg" size="sm" label={null} /> Non-veg
            </button>
          </div>
        </div>

        {/* Category pills slider */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-2">
          {pill("all", "All items", countFor("all"))}
          {visibleCategories.map((c) => pill(c.id, c.name, countFor(c.id)))}
        </div>
      </div>

      {active === "all" ? (
        /* CASE A: category accordion cards */
        <div className="space-y-6">
          <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-line bg-surface-2/70 p-4 text-sm sm:flex-row">
            <div className="flex items-center gap-2 text-ink-muted">
              <Sparkles className="size-4 shrink-0 text-brand-text" aria-hidden />
              <span className="font-semibold text-ink">Category cards:</span>
              <span>tap any card to open or close its dishes</span>
            </div>
            <div className="flex items-center justify-end gap-2 self-stretch sm:self-auto">
              <button
                type="button"
                onClick={() => setOpenIds(visibleCategories.map((c) => c.id))}
                className="rounded-xl border border-line bg-surface px-3.5 py-1.5 text-sm font-semibold text-ink shadow-card transition hover:bg-surface-2"
              >
                Expand all ({visibleCategories.length})
              </button>
              <button
                type="button"
                onClick={() => setOpenIds([])}
                className="rounded-xl border border-line bg-surface px-3.5 py-1.5 text-sm font-semibold text-ink shadow-card transition hover:bg-surface-2"
              >
                Collapse all
              </button>
            </div>
          </div>

          <div className="space-y-5">
            {visibleCategories.map((cat, ci) => {
              const list = matching(cat.id);
              const all = items.filter((i) => i.categoryId === cat.id);
              const prices = all.flatMap((i) => (i.variants?.length ? i.variants.filter((v) => diet === "all" || (v.diet ?? i.diet) === diet).map((v) => v.price) : dietMatch(i) ? [i.price] : []));
              const minPrice = prices.length ? Math.min(...prices) : 0;
              // Dishes offered in that diet (a Fried Rice with Veg + Chicken options counts in both)
              const vegCount = all.filter((i) => dietsOf(i).includes("veg")).length;
              const nonVegCount = all.filter((i) => dietsOf(i).includes("nonveg")).length;
              const isOpen = (q.length > 0 && list.length > 0) || openIds.includes(cat.id);

              return (
                <div
                  key={cat.id}
                  className={cn(
                    "overflow-hidden rounded-3xl border transition duration-300",
                    isOpen ? "border-brand/40 bg-surface shadow-raised ring-1 ring-brand/20" : "border-line bg-surface/90 hover:border-line-strong hover:shadow-card"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggle(cat.id)}
                    aria-expanded={isOpen}
                    className="group flex w-full cursor-pointer flex-col justify-between gap-4 p-4 text-left sm:flex-row sm:items-center sm:p-6"
                  >
                    <div className="flex items-start gap-4 sm:items-center">
                      {/* Category thumbnail: photo in a leaf-shaped frame (leaf icon if no photo) */}
                      <div
                        className={cn(
                          "leaf-shape relative flex size-16 shrink-0 items-center justify-center overflow-hidden ring-1 ring-line transition duration-300 group-hover:scale-105 sm:size-20",
                          ci % 2 === 0 ? "bg-brand-soft text-brand-soft-ink" : "bg-accent-soft text-accent-soft-ink"
                        )}
                      >
                        {cat.imageUrl ? (
                          <Image src={cat.imageUrl} alt="" fill sizes="80px" className="object-cover" />
                        ) : (
                          <LeafIcon kind={ci % 2 === 0 ? "ficus" : "broad"} className="size-9 sm:size-11" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1 sm:space-y-1.5">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <h3 className="font-display text-xl font-bold text-ink transition group-hover:text-brand-text sm:text-2xl">{cat.name}</h3>
                          <span className="rounded-full border border-brand/30 bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand-soft-ink">
                            {list.length} {list.length === 1 ? "dish" : "dishes"}
                          </span>
                          {minPrice > 0 && (
                            <span className="rounded-full bg-honey-chip px-2.5 py-0.5 text-xs font-semibold text-honey-chip-ink">
                              Starting at {formatINR(minPrice)}
                            </span>
                          )}
                        </div>
                        {cat.description && <p className="line-clamp-2 text-sm text-ink-muted">{cat.description}</p>}
                        <div className="flex items-center gap-3 pt-0.5 text-xs text-ink-subtle">
                          {vegCount > 0 && (
                            <span className="flex items-center gap-1">
                              <DietMark diet="veg" size="sm" label={null} /> {vegCount} veg
                            </span>
                          )}
                          {diet !== "veg" && nonVegCount > 0 && (
                            <span className="flex items-center gap-1">
                              <DietMark diet="nonveg" size="sm" label={null} /> {nonVegCount} non-veg
                            </span>
                          )}
                          <span aria-hidden>•</span>
                          <span className="font-medium text-brand-text">{isOpen ? "Tap to collapse" : "Tap to view all dishes"}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-end self-end sm:self-center">
                      <span
                        className={cn(
                          "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold shadow-card transition",
                          isOpen ? "bg-brand text-on-brand" : "border border-line bg-surface-2 text-ink group-hover:bg-brand-soft group-hover:text-brand-soft-ink"
                        )}
                      >
                        {isOpen ? "Hide dishes" : `View dishes (${list.length})`}
                        {isOpen ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4 transition group-hover:translate-y-0.5" aria-hidden />}
                      </span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-line px-4 pb-6 pt-2 motion-safe:animate-fade-in sm:px-6">
                      {list.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-line bg-surface-2/50 py-8 text-center">
                          <p className="text-sm font-medium text-ink-muted">No dishes in {cat.name} match your current filter.</p>
                          <button type="button" onClick={clearFilters} className="mt-2 text-sm font-semibold text-brand-text hover:underline">
                            Clear filters
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="mb-3 flex items-center justify-between pt-2 text-xs text-ink-subtle">
                            <span>
                              Showing all {list.length} dishes in {cat.name}
                            </span>
                            <button type="button" onClick={() => toggle(cat.id)} className="hover:text-brand-text">
                              Close this category ↑
                            </button>
                          </div>
                          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                            {list.map((item, i) => (
                              <DishCard key={item.id} item={item} index={i} onAddWithOptions={setPending} />
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* CASE B: a single category selected */
        <div>
          <div className="mb-6 flex flex-col items-start justify-between gap-3 rounded-2xl border border-line bg-surface-2/70 p-4 sm:flex-row sm:items-center">
            <div>
              <span className="text-overline text-brand-text">Filtered category</span>
              <h3 className="font-display text-xl font-bold text-ink sm:text-2xl">
                {activeCategory?.name} ({filteredCount} dishes)
              </h3>
              {activeCategory?.description && <p className="mt-0.5 text-xs text-ink-subtle">{activeCategory.description}</p>}
            </div>
            <button
              type="button"
              onClick={() => setActive("all")}
              className="flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-bold text-on-brand shadow-card transition hover:bg-brand-hover"
            >
              ← View all category cards
            </button>
          </div>
          {filteredCount === 0 ? (
            <div className="rounded-2xl border border-line bg-surface-2/50 py-16 text-center">
              <p className="text-base font-semibold text-ink-muted">No dishes match your selected filter in this category.</p>
              <button type="button" onClick={clearFilters} className="mt-3 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-on-brand">
                Reset all filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {matching(active).map((item, i) => (
                <DishCard key={item.id} item={item} index={i} onAddWithOptions={setPending} />
              ))}
            </div>
          )}
        </div>
      )}

      <VariantModal item={pending} onClose={() => setPending(null)} />
    </>
  );
}
