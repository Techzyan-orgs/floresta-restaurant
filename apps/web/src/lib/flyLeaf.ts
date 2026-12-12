"use client";

/** Must match the id on the navbar cart button. */
export const CART_TARGET_ID = "cart-button";

const LEAF_SVG =
  '<svg viewBox="-55 -110 110 120" width="22" height="22" aria-hidden="true">' +
  '<path d="M0 0C-30-22-33-72 0-100C33-72 30-22 0 0Z" fill="currentColor"/>' +
  '<path d="M0-2V-90" stroke="rgb(0 0 0 / .18)" stroke-width="2.5" fill="none"/></svg>';

/**
 * "Leaf to cart" (DESIGN_SYSTEM §8, §7.5): a leaf flies on an arc from the
 * add button to the cart icon, turning as it goes. Purely decorative; the
 * screen-reader announcement comes from CartProvider. Skipped under reduced
 * motion or when the cart icon isn't on screen.
 */
export function flyLeaf(from: Element | null) {
  if (!from || typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const target = document.getElementById(CART_TARGET_ID);
  if (!target) return;

  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  if (b.width === 0) return;

  const startX = a.left + a.width / 2 - 11;
  const startY = a.top + a.height / 2 - 11;
  const dx = b.left + b.width / 2 - 11 - startX;
  const dy = b.top + b.height / 2 - 11 - startY;

  const leaf = document.createElement("div");
  leaf.innerHTML = LEAF_SVG;
  Object.assign(leaf.style, {
    position: "fixed",
    left: `${startX}px`,
    top: `${startY}px`,
    zIndex: "70",
    pointerEvents: "none",
    color: "var(--brand)",
    filter: "drop-shadow(0 2px 3px rgb(0 0 0 / .2))",
  });
  document.body.appendChild(leaf);

  const lift = Math.min(160, Math.abs(dy) * 0.35 + 60);
  leaf
    .animate(
      [
        { transform: "translate(0, 0) rotate(0deg) scale(0.6)", opacity: 0 },
        { transform: "translate(0, -12px) rotate(20deg) scale(1.1)", opacity: 1, offset: 0.12 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - lift}px) rotate(200deg) scale(1)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px) rotate(360deg) scale(0.35)`, opacity: 0.2 },
      ],
      { duration: 750, easing: "cubic-bezier(.45,0,.35,1)" }
    )
    .finished.finally(() => leaf.remove());
}
