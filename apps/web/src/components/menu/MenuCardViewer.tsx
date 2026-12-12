"use client";

import Image, { type StaticImageData } from "next/image";
import { BookOpen, ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { site } from "@shared/config/site";
import { cn } from "@shared/lib/format";
import cover from "@/data/menu/page-01-cover.png";
import p1 from "@/data/menu/page-02-soups-veg-starters.png";
import p2 from "@/data/menu/page-03-nonveg-starters.png";
import p3 from "@/data/menu/page-04-chinese-mains.png";
import p4 from "@/data/menu/page-05-rice-and-noodles.png";
import p5 from "@/data/menu/page-06-rice-indian-veg-dal.png";
import p6 from "@/data/menu/page-07-indian-mains-biriyani.png";
import p7 from "@/data/menu/page-08-tandoor.png";
import p8 from "@/data/menu/page-09-breads-sides-drinks-desserts.png";

const PAGES: { src: StaticImageData; title: string }[] = [
  { src: p1, title: "Soups & veg starters" },
  { src: p2, title: "Chicken & fish starters" },
  { src: p3, title: "Chinese main course" },
  { src: p4, title: "Fried rice & noodles" },
  { src: p5, title: "Pulao, Indian veg & dal" },
  { src: p6, title: "Indian mains & biriyani" },
  { src: p7, title: "The tandoor collection" },
  { src: p8, title: "Roti, sides, mocktails & desserts" },
];

/** How long one page turn takes (keep in step with the CSS transition below) */
const TURN_MS = 900;

type Face = { kind: "cover" } | { kind: "back" } | { kind: "page"; index: number } | { kind: "paper" };

/**
 * Leaves of the book. A leaf is one sheet: its front shows on the right, and once
 * turned its back shows on the left, exactly like paper.
 * - Spread (wide screens): cover | p1·p2 | p3·p4 | p5·p6 | p7·p8 | back cover
 * - Single (phones): one page at a time, the back of each sheet is plain paper
 */
function leavesFor(spread: boolean): { front: Face; back: Face }[] {
  if (!spread) {
    return [{ front: { kind: "cover" }, back: { kind: "paper" } }, ...PAGES.map((_, i) => ({ front: { kind: "page", index: i } as Face, back: { kind: "paper" } as Face }))];
  }
  const faces: Face[] = [{ kind: "cover" }, ...PAGES.map((_, i) => ({ kind: "page", index: i }) as Face), { kind: "back" }];
  const out: { front: Face; back: Face }[] = [];
  for (let i = 0; i < faces.length; i += 2) out.push({ front: faces[i], back: faces[i + 1] ?? { kind: "paper" } });
  return out;
}

function FaceContent({ face, side, sizes }: { face: Face; side: "front" | "back"; sizes: string }) {
  if (face.kind === "page") {
    const page = PAGES[face.index];
    return (
      <Image
        src={page.src}
        alt={`Menu page ${face.index + 1} of ${PAGES.length}: ${page.title}`}
        fill
        sizes={sizes}
        // Sheets near the open spread load ahead, so a turn never reveals a blank page
        loading="eager"
        className="select-none object-cover"
        draggable={false}
      />
    );
  }
  if (face.kind === "cover") {
    return (
      <Image
        src={cover}
        alt={`${site.name} menu: cover`}
        fill
        sizes={sizes}
        loading="eager"
        className="select-none object-cover"
        draggable={false}
      />
    );
  }
  if (face.kind === "back") {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-5 bg-[radial-gradient(ellipse_at_center,#1d2a1a_0%,#0f170e_70%,#080c07_100%)] p-6 text-center">
        <div className="absolute inset-3 rounded-sm border border-[#d9b36a]/40" aria-hidden />
        <>
          <p className="font-display text-2xl italic text-[#e9cf94]">{site.motto}</p>
          <p className="text-sm text-[#e9cf94]/80">Thank you, visit again.</p>
          <p className="text-xs text-[#e9cf94]/60">{site.contact.phoneDisplay}</p>
        </>
      </div>
    );
  }
  // The plain back of a sheet: warm paper with a faint gradient toward the spine
  return <div className={cn("h-full", side === "back" ? "bg-[linear-gradient(to_left,#151a14,#0d110d_85%,#070907)]" : "bg-[#0d110d]")} />;
}

function useIsWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px) and (min-aspect-ratio: 4/3)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return wide;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const clampScale = (s: number) => Math.round(Math.min(MAX_SCALE, Math.max(MIN_SCALE, s)) * 100) / 100;

/**
 * The book. Zoom enlarges the book itself, so pages still turn with the same flip
 * while zoomed: buttons, + / − keys, Ctrl + mouse wheel, pinch, or double-click /
 * double-tap (fitted ↔ 250%). When zoomed, dragging moves around the page; the arrow
 * buttons and keys keep turning pages.
 */
function FlipBook({ onClose, closeRequestRef }: { onClose: () => void; closeRequestRef: MutableRefObject<() => void> }) {
  const spread = useIsWide();
  const leaves = leavesFor(spread);
  // `turned` = how many leaves now lie on the left
  const [turned, setTurned] = useState(0);
  // The leaf that is mid-turn sits on top of everything until it lands
  const [moving, setMoving] = useState<number | null>(null);
  const [scale, setScale] = useState(1);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const book = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const pinch = useRef<{ dist: number; scale: number } | null>(null);
  // Keeps the point under the cursor / fingers (or the centre) in place while zooming
  const anchor = useRef<{ fx: number; fy: number; cx: number; cy: number } | null>(null);

  // Switching between spread and single changes the leaves: keep roughly the same page in view
  const prevSpread = useRef(spread);
  useEffect(() => {
    if (prevSpread.current === spread) return;
    prevSpread.current = spread;
    setTurned((t) => (spread ? Math.ceil(t / 2) : Math.max(0, t * 2 - 1)));
  }, [spread]);

  const turnTo = useCallback(
    (next: number) => {
      if (next < 0 || next > leaves.length || next === turned) return;
      setMoving(next > turned ? turned : next);
      setTurned(next);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setMoving(null), TURN_MS);
    },
    [leaves.length, turned]
  );
  const next = useCallback(() => turnTo(turned + 1), [turnTo, turned]);
  const prev = useCallback(() => turnTo(turned - 1), [turnTo, turned]);

  const zoomTo = useCallback((target: number, at?: { x: number; y: number }) => {
    const el = viewport.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = at ? at.x - rect.left : rect.width / 2;
    const cy = at ? at.y - rect.top : rect.height / 2;
    anchor.current = { fx: (el.scrollLeft + cx) / el.scrollWidth, fy: (el.scrollTop + cy) / el.scrollHeight, cx, cy };
    setScale(clampScale(target));
  }, []);

  useLayoutEffect(() => {
    const el = viewport.current;
    const a = anchor.current;
    if (!el || !a) return;
    anchor.current = null;
    el.scrollLeft = a.fx * el.scrollWidth - a.cx;
    el.scrollTop = a.fy * el.scrollHeight - a.cy;
  }, [scale]);

  // Escape zooms back out first, then closes the book
  useEffect(() => {
    closeRequestRef.current = () => (scale > 1 ? zoomTo(1) : onClose());
  }, [closeRequestRef, scale, zoomTo, onClose]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (tapTimer.current) clearTimeout(tapTimer.current);
    },
    []
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "PageDown") next();
      else if (e.key === "ArrowLeft" || e.key === "PageUp") prev();
      else if (e.key === "Home") turnTo(0);
      else if (e.key === "End") turnTo(leaves.length);
      else if (e.key === "+" || e.key === "=") zoomTo(scale + 0.5);
      else if (e.key === "-" || e.key === "_") zoomTo(scale - 0.5);
      else if (e.key === "0") zoomTo(1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, turnTo, leaves.length, scale, zoomTo]);

  // Ctrl + wheel (and trackpad pinch, which browsers report the same way) zooms
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomTo(scale * Math.exp(-e.deltaY / 300), { x: e.clientX, y: e.clientY });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [scale, zoomTo]);

  // What the reader sees now, for the counter and screen readers
  const leftFace = turned > 0 ? leaves[turned - 1].back : undefined;
  const rightFace = leaves[turned]?.front;
  const label = (() => {
    const faceName = (f: Face | undefined) => (f?.kind === "page" ? `page ${f.index + 1}` : f?.kind === "cover" ? "cover" : f?.kind === "back" ? "back cover" : null);
    const names = (spread ? [faceName(leftFace), faceName(rightFace)] : [faceName(rightFace) ?? faceName(leftFace)]).filter(Boolean) as string[];
    return names.length ? names.join(" & ") : "back cover";
  })();

  // The closed book sits centred; once opened it shows both halves of the spread
  const shift = spread ? (turned === 0 ? "-25%" : turned === leaves.length ? "25%" : "0%") : "0%";
  // Fitted size; zoom multiplies it. Larger zoom asks for sharper images.
  const fitted = spread ? "min(94vw, calc((100dvh - 10rem) * 1.5))" : "min(92vw, calc((100dvh - 10rem) * 0.75))";
  const sizes = `${Math.round((spread ? 47 : 92) * scale)}vw`;

  return (
    // Layout sizes are inline so the header and controls can never be pushed off screen by a zoomed book
    <div className="flex w-full flex-col items-center gap-3 overflow-hidden px-3 py-3" style={{ height: "100dvh" }}>
      <div className="flex w-full max-w-6xl shrink-0 items-center justify-between gap-3 text-[#e9cf94]">
        <h2 id="menu-card-title" className="font-display text-lg font-semibold sm:text-xl">
          Our menu card
        </h2>
        <button type="button" onClick={onClose} aria-label="Close menu card" className="flex size-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20">
          <X className="size-5" aria-hidden />
        </button>
      </div>

      {/* Stage: scrolls when the book is zoomed larger than the screen */}
      <div
        ref={viewport}
        style={{ flex: "1 1 0%", minHeight: 0, width: "100%", overflow: "auto" }}
        className={cn("relative w-full min-h-0 flex-1 touch-none select-none overflow-auto overscroll-contain", scale > 1 && "cursor-grab active:cursor-grabbing")}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.current.size === 1) gesture.current = { x: e.clientX, y: e.clientY, moved: false };
          if (pointers.current.size === 2) {
            const [a, b] = [...pointers.current.values()];
            pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale };
            gesture.current = null;
          }
        }}
        onPointerMove={(e) => {
          const last = pointers.current.get(e.pointerId);
          if (!last) return;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pinch.current && pointers.current.size >= 2) {
            const [a, b] = [...pointers.current.values()];
            zoomTo(pinch.current.scale * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.dist), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
            return;
          }
          const g = gesture.current;
          if (!g) return;
          if (Math.abs(e.clientX - g.x) > 8 || Math.abs(e.clientY - g.y) > 8) g.moved = true;
          if (scale > 1) {
            // Zoomed: dragging moves around the page
            e.currentTarget.scrollLeft -= e.clientX - last.x;
            e.currentTarget.scrollTop -= e.clientY - last.y;
          }
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId);
          if (pointers.current.size < 2) pinch.current = null;
          const g = gesture.current;
          if (pointers.current.size > 0 || !g) return;
          gesture.current = null;
          const dx = e.clientX - g.x;
          const dy = e.clientY - g.y;
          // Fitted: a swipe turns the page (zoomed, the drag was a pan)
          if (scale === 1 && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) return void (dx < 0 ? next() : prev());
          if (g.moved) return;
          if (tapTimer.current) {
            // Double-tap / double-click: zoom in on that spot, or back out
            clearTimeout(tapTimer.current);
            tapTimer.current = null;
            zoomTo(scale > 1 ? 1 : 2.5, { x: e.clientX, y: e.clientY });
            return;
          }
          const x = e.clientX;
          tapTimer.current = setTimeout(() => {
            tapTimer.current = null;
            const rect = book.current?.getBoundingClientRect();
            // A single tap on the fitted book: right half turns forward, left half back
            if (scale > 1 || !rect || x < rect.left || x > rect.right) return;
            if (x - rect.left > rect.width / 2) next();
            else prev();
          }, 250);
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId);
          pinch.current = null;
          gesture.current = null;
        }}
      >
        <div className="flex min-h-full w-max min-w-full items-center justify-center p-2">
          {/* The book */}
          <div
            ref={book}
            className="relative shrink-0 [perspective:2400px]"
            style={{ width: `calc(${fitted} * ${scale})`, aspectRatio: spread ? "6 / 4" : "3 / 4" }}
          >
            <div className="absolute inset-0 transition-transform duration-700 ease-out motion-reduce:transition-none" style={{ transform: `translateX(${shift})` }}>
              {/* Spine shadow between the pages */}
              {spread && turned > 0 && turned < leaves.length && (
                <div className="pointer-events-none absolute inset-y-0 left-1/2 z-[999] w-[8%] -translate-x-1/2 bg-[linear-gradient(to_right,transparent,rgba(0,0,0,0.35)_45%,rgba(0,0,0,0.45)_50%,rgba(0,0,0,0.35)_55%,transparent)]" aria-hidden />
              )}
              {leaves.map((leaf, i) => {
                const isTurned = i < turned;
                // Unturned sheets stack first-on-top; turned ones last-on-top; the moving one above all
                const z = moving === i ? 500 : isTurned ? 100 + i : 100 + leaves.length - i;
                // Only the sheets near the open spread are drawn; the rest load when they come close
                const near = Math.abs(i - turned) <= 2 || Math.abs(i - (turned - 1)) <= 2;
                return (
                  <div
                    key={`${spread ? "s" : "p"}-${i}`}
                    className="absolute inset-y-0 origin-left [transform-style:preserve-3d] motion-safe:transition-transform motion-safe:duration-[900ms] motion-safe:ease-[cubic-bezier(0.645,0.045,0.355,1)]"
                    style={{
                      left: spread ? "50%" : "0%",
                      width: spread ? "50%" : "100%",
                      zIndex: z,
                      transform: `rotateY(${isTurned ? -180 : 0}deg)`,
                      // Phones: once a sheet is turned it leaves the stage
                      visibility: !spread && isTurned && moving !== i ? "hidden" : "visible",
                    }}
                    aria-hidden={!(i === turned || i === turned - 1)}
                  >
                    {/* Front */}
                    <div className="absolute inset-0 overflow-hidden rounded-r-md bg-[#0d110d] shadow-[0_20px_50px_rgba(0,0,0,0.55)] [backface-visibility:hidden]">
                      {near && <FaceContent face={leaf.front} side="front" sizes={sizes} />}
                      <div className="pointer-events-none absolute inset-y-0 left-0 w-[6%] bg-gradient-to-r from-black/35 to-transparent" aria-hidden />
                      <div className={cn("pointer-events-none absolute inset-0 bg-gradient-to-l from-transparent via-white/10 to-black/40 opacity-0 transition-opacity duration-[450ms]", moving === i && "opacity-100")} aria-hidden />
                    </div>
                    {/* Back */}
                    <div className="absolute inset-0 overflow-hidden rounded-l-md bg-[#0d110d] shadow-[0_20px_50px_rgba(0,0,0,0.55)] [backface-visibility:hidden] [transform:rotateY(180deg)]">
                      {near && <FaceContent face={leaf.back} side="back" sizes={sizes} />}
                      <div className="pointer-events-none absolute inset-y-0 right-0 w-[6%] bg-gradient-to-l from-black/35 to-transparent" aria-hidden />
                      <div className={cn("pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-black/40 opacity-0 transition-opacity duration-[450ms]", moving === i && "opacity-100")} aria-hidden />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-2 text-[#e9cf94]" style={{ flexShrink: 0 }}>
        <div className="flex items-center gap-3">
          <NavButton onClick={prev} disabled={turned === 0} label="Previous page">
            <ChevronLeft className="size-5" aria-hidden />
          </NavButton>
          <p className="min-w-36 text-center text-sm capitalize" aria-live="polite">
            {label}
          </p>
          <NavButton onClick={next} disabled={turned === leaves.length} label="Next page">
            <ChevronRight className="size-5" aria-hidden />
          </NavButton>
        </div>
        <div className="flex items-center gap-2 sm:ml-4" role="group" aria-label="Zoom">
          <NavButton onClick={() => zoomTo(scale - 0.5)} disabled={scale <= MIN_SCALE} label="Zoom out">
            <ZoomOut className="size-5" aria-hidden />
          </NavButton>
          <button type="button" onClick={() => zoomTo(1)} disabled={scale === 1} aria-label="Fit to screen" className="w-14 text-center text-sm tabular-nums disabled:cursor-default">
            {Math.round(scale * 100)}%
          </button>
          <NavButton onClick={() => zoomTo(scale + 0.5)} disabled={scale >= MAX_SCALE} label="Zoom in">
            <ZoomIn className="size-5" aria-hidden />
          </NavButton>
        </div>
      </div>
      <p className="hidden shrink-0 text-center text-xs text-[#e9cf94]/60 sm:block">
        Swipe, tap a page or use the arrow keys to turn pages · double-click, pinch or Ctrl + scroll to zoom · drag to move around when zoomed
      </p>
    </div>
  );
}

function NavButton({ onClick, disabled, label, children }: { onClick: () => void; disabled: boolean; label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex size-11 items-center justify-center rounded-full border border-[#e9cf94]/30 bg-white/5 transition hover:bg-white/15 disabled:opacity-30"
    >
      {children}
    </button>
  );
}

/**
 * The printed menu card as a book you can leaf through (DESIGN_SYSTEM §9.11, the
 * printed-menu viewer). A teaser banner sits above the menu explorer; the book opens
 * full-screen in a native <dialog> (focus trap, Escape and focus restore built in).
 */
export function MenuCardViewer() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const closeRequestRef = useRef<() => void>(() => setOpen(false));

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    if (!open) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, [open]);

  return (
    <>
      <div className="mb-10 flex flex-col items-center justify-between gap-4 rounded-2xl border border-brand/30 bg-brand-soft/60 p-4 sm:flex-row sm:p-5">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open the menu card"
            className="relative h-20 w-[3.75rem] shrink-0 overflow-hidden rounded-lg border border-brand/40 shadow-md transition-transform hover:scale-105"
          >
            <Image src={cover} alt="" fill sizes="60px" className="object-cover" />
          </button>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand-text">Our printed menu</p>
            <h3 className="font-display text-base font-bold text-ink sm:text-lg">Prefer leafing through the menu card?</h3>
            <p className="text-xs text-ink-muted sm:text-sm">Turn the pages of our {PAGES.length}-page menu, just like at the table.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-md transition hover:opacity-90"
        >
          <BookOpen className="size-4" aria-hidden /> Open menu card
        </button>
      </div>

      <dialog
        ref={ref}
        aria-labelledby="menu-card-title"
        onCancel={(e) => {
          e.preventDefault();
          closeRequestRef.current();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
        style={{ width: "100vw", height: "100dvh", maxWidth: "none", maxHeight: "none" }}
        className="m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-[radial-gradient(ellipse_at_center,#1b2318_0%,#0a0d09_75%)] p-0 backdrop:bg-black/80 motion-safe:animate-fade-in [&:not([open])]:hidden"
      >
        {open && <FlipBook onClose={() => setOpen(false)} closeRequestRef={closeRequestRef} />}
      </dialog>
    </>
  );
}
