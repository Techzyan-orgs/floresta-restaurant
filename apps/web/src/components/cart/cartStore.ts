"use client";

import type { Diet } from "@shared/components/ui/DietMark";
import type { MenuItem } from "@/data/menu/types";

export interface CartLine {
  /** itemId or itemId:variantId */
  key: string;
  itemId: string;
  variantId?: string;
  name: string;
  variantLabel?: string;
  diet: Diet;
  /** Preview price, refreshed from the live menu; the database decides the charged amount (ADR-001 §4.6). */
  unitPrice: number;
  quantity: number;
}

const STORAGE_KEY = "floresta_cart_v1";
export const MAX_QUANTITY = 50;
/** A tray untouched for this long is discarded (prices, the menu and the visit have moved on). */
export const CART_TTL_MS = 3 * 86_400_000;
const EMPTY: CartLine[] = [];

let lines: CartLine[] | null = null;
const listeners = new Set<() => void>();

const isLine = (l: unknown): l is CartLine => {
  const x = l as Partial<CartLine> | null;
  return (
    !!x &&
    typeof x.key === "string" &&
    typeof x.itemId === "string" &&
    x.itemId.length > 0 &&
    (x.variantId === undefined || typeof x.variantId === "string") &&
    typeof x.name === "string" &&
    (x.diet === "veg" || x.diet === "nonveg") &&
    Number.isFinite(x.unitPrice) &&
    Number.isInteger(x.quantity) &&
    x.quantity! > 0 &&
    x.quantity! <= MAX_QUANTITY
  );
};

/** Stored as { savedAt, lines }; older builds stored a bare array. */
export function parseStoredCart(raw: string | null, now = Date.now()): CartLine[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    const stored = Array.isArray(parsed) ? { savedAt: now, lines: parsed } : (parsed as { savedAt?: unknown; lines?: unknown } | null);
    if (!stored || !Array.isArray(stored.lines)) return EMPTY;
    if (typeof stored.savedAt !== "number" || now - stored.savedAt > CART_TTL_MS) return EMPTY;
    return stored.lines.filter(isLine);
  } catch {
    return EMPTY;
  }
}

function load(): CartLine[] {
  try {
    return parseStoredCart(localStorage.getItem(STORAGE_KEY));
  } catch {
    return EMPTY;
  }
}

function commit(next: CartLine[]) {
  lines = next;
  try {
    if (next.length) localStorage.setItem(STORAGE_KEY, JSON.stringify({ savedAt: Date.now(), lines: next }));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage full / unavailable: the cart still works for this visit
  }
  listeners.forEach((l) => l());
}

/**
 * Brings tray lines in line with the live menu: current names, prices and
 * diet marks; lines for dishes or options that are gone or sold out are
 * dropped. Pure, so it can be tested.
 */
export function reconcileLines(current: CartLine[], menu: MenuItem[]): { lines: CartLine[]; removed: string[]; changed: boolean } {
  const byId = new Map(menu.map((i) => [i.id, i]));
  const removed: string[] = [];
  let changed = false;
  const next: CartLine[] = [];
  for (const l of current) {
    const item = byId.get(l.itemId);
    const variant = l.variantId ? item?.variants?.find((v) => v.id === l.variantId) : undefined;
    const needsVariant = !!item?.variants?.length;
    if (!item || !item.available || (needsVariant ? !variant || variant.available === false : !!l.variantId)) {
      removed.push(l.variantLabel ? `${l.name} (${l.variantLabel})` : l.name);
      changed = true;
      continue;
    }
    const fresh: CartLine = {
      ...l,
      name: item.name,
      variantLabel: variant?.label,
      diet: variant?.diet ?? item.diet,
      unitPrice: variant?.price ?? item.price,
    };
    if (fresh.name !== l.name || fresh.variantLabel !== l.variantLabel || fresh.diet !== l.diet || fresh.unitPrice !== l.unitPrice) changed = true;
    next.push(fresh);
  }
  return { lines: changed ? next : current, removed, changed };
}

export const cartStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        lines = load();
        listener();
      }
    };
    window.addEventListener("storage", onStorage); // keep tabs in sync
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  },
  getSnapshot(): CartLine[] {
    if (lines === null) lines = load();
    return lines;
  },
  getServerSnapshot(): CartLine[] {
    return EMPTY;
  },
  add(line: Omit<CartLine, "quantity">, quantity = 1) {
    const current = cartStore.getSnapshot();
    const existing = current.find((l) => l.key === line.key);
    if (existing) {
      commit(current.map((l) => (l.key === line.key ? { ...l, quantity: Math.min(MAX_QUANTITY, l.quantity + quantity) } : l)));
    } else {
      commit([...current, { ...line, quantity: Math.min(MAX_QUANTITY, quantity) }]);
    }
  },
  setQuantity(key: string, quantity: number) {
    const current = cartStore.getSnapshot();
    commit(
      quantity <= 0
        ? current.filter((l) => l.key !== key)
        : current.map((l) => (l.key === key ? { ...l, quantity: Math.min(MAX_QUANTITY, quantity) } : l))
    );
  },
  /** Applies reconcileLines to the stored tray; returns the names of removed lines. */
  reconcile(menu: MenuItem[]): string[] {
    const result = reconcileLines(cartStore.getSnapshot(), menu);
    if (result.changed) commit(result.lines);
    return result.removed;
  },
  clear() {
    commit(EMPTY);
  },
};
