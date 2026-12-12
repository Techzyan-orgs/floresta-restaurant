"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import type { MenuItem } from "@/data/menu/types";
import { cartStore, type CartLine } from "./cartStore";

interface CartContextValue {
  lines: CartLine[];
  totalItems: number;
  /** Preview subtotal in rupees — never shown as the final charged total. */
  subtotal: number;
  quantityOf: (key: string) => number;
  add: (line: Omit<CartLine, "quantity">) => void;
  setQuantity: (key: string, quantity: number) => void;
  clear: () => void;
  isOpen: boolean;
  open: () => void;
  close: () => void;
  /** Increments on every add; drives the one-shot "bump" feedback (DESIGN_SYSTEM §8). */
  addPulse: number;
  /** Dishes taken out of the tray because they're no longer on the menu or sold out */
  removedNotice: string | null;
  dismissRemovedNotice: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

/**
 * Order tray state for the storefront. `menu` is the live menu: the stored
 * tray is checked against it on every change, so prices are current and
 * sold-out or removed dishes leave the tray with a notice.
 */
export function CartProvider({ menu, children }: { menu: MenuItem[]; children: ReactNode }) {
  const lines = useSyncExternalStore(cartStore.subscribe, cartStore.getSnapshot, cartStore.getServerSnapshot);
  const [isOpen, setIsOpen] = useState(false);
  const [addPulse, setAddPulse] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const [removedNotice, setRemovedNotice] = useState<string | null>(null);

  useEffect(() => {
    const removed = cartStore.reconcile(menu);
    if (removed.length) {
      const text = `${removed.join(", ")} ${removed.length === 1 ? "is" : "are"} no longer available and ${removed.length === 1 ? "was" : "were"} removed from your tray.`;
      // Syncing with an external store (the saved tray): the notice describes what just changed
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRemovedNotice(text);
      setAnnouncement(text);
    }
  }, [lines, menu]);

  const add = useCallback((line: Omit<CartLine, "quantity">) => {
    cartStore.add(line);
    setAddPulse((n) => n + 1);
    setAnnouncement(`Added ${line.name}${line.variantLabel ? `, ${line.variantLabel}` : ""} to your order.`);
  }, []);

  const value = useMemo<CartContextValue>(() => {
    const totalItems = lines.reduce((n, l) => n + l.quantity, 0);
    const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
    return {
      lines,
      totalItems,
      subtotal,
      quantityOf: (key) => lines.find((l) => l.key === key)?.quantity ?? 0,
      add,
      setQuantity: cartStore.setQuantity,
      clear: cartStore.clear,
      isOpen,
      open: () => setIsOpen(true),
      close: () => setIsOpen(false),
      addPulse,
      removedNotice,
      dismissRemovedNotice: () => setRemovedNotice(null),
    };
  }, [lines, add, isOpen, addPulse, removedNotice]);

  return (
    <CartContext.Provider value={value}>
      {children}
      {/* Polite announcement for screen readers (DESIGN_SYSTEM §13) */}
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
