"use client";

import { ChevronLeft, ChevronRight, Maximize2, Sparkles, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { site, type GalleryCategory } from "@shared/config/site";
import { ForestEdge } from "@/components/forest/ForestEdge";
import { cn } from "@shared/lib/format";

const TABS: { id: "all" | GalleryCategory; label: string }[] = [
  { id: "all", label: "All photos" },
  { id: "forest", label: "Jungle ambience" },
  { id: "food", label: "Delicious food" },
  { id: "celebration", label: "Celebrations" },
];

const CATEGORY_LABEL: Record<GalleryCategory, string> = { forest: "Forest room", food: "Food", celebration: "Celebration" };

/**
 * Mirrors Spicy Garden's AmbianceGallery (DESIGN_SYSTEM §2.3): chip header,
 * filter tabs, 2/3/4-column grid with hover caption, full-screen lightbox.
 * Real photos only (site.gallery); a filter tab shows only when it has photos.
 */
export function AmbianceGallery() {
  const [filter, setFilter] = useState<"all" | GalleryCategory>("all");
  const [index, setIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const images = filter === "all" ? site.gallery : site.gallery.filter((g) => g.category === filter);
  const current = index !== null ? images[index] : null;

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (current && !d.open) d.showModal();
    if (!current && d.open) d.close();
  }, [current]);

  const prev = () => setIndex((i) => (i === null ? null : (i - 1 + images.length) % images.length));
  const next = () => setIndex((i) => (i === null ? null : (i + 1) % images.length));

  return (
    <section id="gallery" className="relative scroll-mt-20 border-t border-line/60 bg-surface-2 py-20">
      <ForestEdge className="text-surface-2" />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-10 max-w-3xl text-center">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-soft-ink">
            <Sparkles className="size-3.5" aria-hidden /> Jungle ambience &amp; firefly lights
          </div>
          <h2 className="font-display text-3xl font-bold text-ink sm:text-4xl">Experience the forest ambience &amp; delicious dishes</h2>
          <p className="mt-2 text-sm text-ink-muted">
            Step into the jungle in {site.contact.locality}: trees overhead, vines on the walls and warm light at every table. The perfect forest vibe for photos, dates and get-togethers.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {TABS.filter((tab) => tab.id === "all" || site.gallery.some((g) => g.category === tab.id)).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filter === tab.id}
                onClick={() => {
                  setFilter(tab.id);
                  setIndex(null);
                }}
                className={cn(
                  "rounded-xl px-4 py-1.5 text-sm font-semibold transition",
                  filter === tab.id ? "bg-brand text-on-brand shadow-card" : "border border-line bg-surface text-ink-muted hover:bg-surface-2"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {images.map((image, i) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Open ${image.title}`}
              className={cn(
                "group relative aspect-4/3 overflow-hidden border border-line text-left shadow-card transition duration-300 hover:shadow-overlay",
                i % 5 === 1 ? "leaf-frame" : "rounded-2xl"
              )}
            >
              <Image
                src={image.image}
                alt={image.title}
                fill
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                className="object-cover transition duration-500 motion-safe:group-hover:scale-110"
              />
              <span className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/80 via-black/20 to-transparent p-3.5 text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                <span className="text-xs font-bold uppercase tracking-widest text-honey-300">{CATEGORY_LABEL[image.category]}</span>
                <span className="line-clamp-1 text-sm font-bold">{image.title}</span>
                <span className="mt-1 flex items-center gap-1 text-xs text-white/80">
                  <Maximize2 className="size-3" aria-hidden /> Tap to enlarge
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Lightbox */}
      <dialog
        ref={dialogRef}
        aria-label={current?.title ?? "Photo"}
        onCancel={(e) => {
          e.preventDefault();
          setIndex(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") prev();
          if (e.key === "ArrowRight") next();
        }}
        className="m-0 size-full max-h-none max-w-none bg-black/95 p-3 text-white backdrop:bg-black/80 sm:p-6 [&:not([open])]:hidden"
      >
        {current && (
          <div className="flex size-full items-center justify-center">
            <button
              type="button"
              onClick={() => setIndex(null)}
              aria-label="Close photo"
              className="absolute right-4 top-4 z-20 rounded-full bg-white/10 p-2.5 text-white shadow-raised transition hover:bg-brand active:scale-95"
            >
              <X className="size-5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={prev}
              aria-label="Previous photo"
              className="absolute left-2 top-1/2 z-20 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white transition hover:bg-brand active:scale-95 sm:left-4"
            >
              <ChevronLeft className="size-6" aria-hidden />
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Next photo"
              className="absolute right-2 top-1/2 z-20 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white transition hover:bg-brand active:scale-95 sm:right-4"
            >
              <ChevronRight className="size-6" aria-hidden />
            </button>
            <div className="flex w-full max-w-4xl select-none flex-col items-center">
              <div className="relative aspect-4/3 max-h-[72vh] w-full overflow-hidden rounded-2xl border border-white/10 sm:aspect-16/10">
                <Image src={current.image} alt={current.title} fill sizes="(max-width: 1200px) 90vw, 1100px" className="object-contain" />
              </div>
              <div className="mt-4 max-w-lg px-2 text-center">
                <h4 className="font-display text-lg font-bold">{current.title}</h4>
                <p className="mt-1 text-sm text-white/75">{current.description}</p>
                <p className="mt-1.5 font-mono text-xs font-bold text-white/60">
                  {index! + 1} of {images.length}
                </p>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
