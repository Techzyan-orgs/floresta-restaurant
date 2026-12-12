"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@shared/lib/format";

/**
 * Centred modal — the only overlay style on the storefront (DESIGN_SYSTEM §9.13),
 * matching Spicy Garden's modals (order tray, preference picker, booking).
 * Native <dialog>: focus trap, Escape and focus restore built in.
 */
export function Modal({
  open,
  onClose,
  labelledBy,
  size = "lg",
  flush = false,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** id of the heading inside the modal */
  labelledBy: string;
  size?: "lg" | "xl" | "2xl";
  /** No inner padding (the content lays out its own header / panes) */
  flush?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Close on a backdrop click only when the press also STARTED on the backdrop, so a text
  // selection dragged out of a field doesn't throw away a half-filled form
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    if (!open) return;
    // Native modal dialogs don't stop the page behind from scrolling on iOS Safari
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedBackdrop.current) onClose();
        pressedBackdrop.current = false;
      }}
      className={cn(
        "m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-hidden rounded-3xl border border-line bg-surface p-0 text-ink shadow-overlay",
        "motion-safe:animate-fade-in [&:not([open])]:hidden",
        size === "lg" ? "max-w-lg" : size === "xl" ? "max-w-2xl" : "max-w-5xl"
      )}
    >
      <div className={cn("relative flex max-h-[92dvh] flex-col", !flush && "p-4 sm:p-5", className)}>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 flex size-10 items-center justify-center rounded-full text-ink-subtle transition hover:bg-surface-2 hover:text-ink"
        >
          <X className="size-5" aria-hidden />
        </button>
        {children}
      </div>
    </dialog>
  );
}
