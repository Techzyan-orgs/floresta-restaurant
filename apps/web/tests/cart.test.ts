import { describe, expect, it } from "vitest";
import { CART_TTL_MS, parseStoredCart, reconcileLines, type CartLine } from "@/components/cart/cartStore";
import type { MenuItem } from "@/data/menu/types";

const menu: MenuItem[] = [
  { id: "dal-fry", categoryId: "dal", name: "Dal Fry", description: "", diet: "veg", price: 140, available: true },
  {
    id: "fried-rice",
    categoryId: "fried-rice",
    name: "Fried Rice",
    description: "",
    diet: "veg",
    price: 150,
    available: true,
    variants: [
      { id: "veg", label: "Veg", price: 150, diet: "veg" },
      { id: "chicken", label: "Chicken", price: 190, diet: "nonveg" },
    ],
  },
  { id: "sold-out", categoryId: "dal", name: "Sold Out Dish", description: "", diet: "veg", price: 99, available: false },
];

const line = (over: Partial<CartLine>): CartLine => ({ key: "dal-fry", itemId: "dal-fry", name: "Dal Fry", diet: "veg", unitPrice: 140, quantity: 1, ...over });

describe("reconcileLines", () => {
  it("keeps current lines untouched (same array) when nothing changed", () => {
    const current = [line({})];
    const r = reconcileLines(current, menu);
    expect(r.changed).toBe(false);
    expect(r.lines).toBe(current);
  });

  it("refreshes stale prices, names and option labels from the live menu", () => {
    const r = reconcileLines(
      [line({ unitPrice: 120, name: "Dal fry (old)" }), line({ key: "fried-rice:chicken", itemId: "fried-rice", variantId: "chicken", variantLabel: "Chkn", diet: "nonveg", unitPrice: 170 })],
      menu
    );
    expect(r.changed).toBe(true);
    expect(r.lines.map((l) => [l.name, l.variantLabel, l.unitPrice])).toEqual([
      ["Dal Fry", undefined, 140],
      ["Fried Rice", "Chicken", 190],
    ]);
  });

  it("removes dishes that are sold out, gone, or whose option is gone or missing", () => {
    const r = reconcileLines(
      [
        line({ key: "sold-out", itemId: "sold-out", name: "Sold Out Dish" }),
        line({ key: "ghost", itemId: "ghost", name: "Ghost" }),
        line({ key: "fried-rice:prawn", itemId: "fried-rice", variantId: "prawn", variantLabel: "Prawn", name: "Fried Rice" }),
        line({ key: "fried-rice", itemId: "fried-rice", name: "Fried Rice" }),
        line({}),
      ],
      menu
    );
    expect(r.lines.map((l) => l.key)).toEqual(["dal-fry"]);
    expect(r.removed).toEqual(["Sold Out Dish", "Ghost", "Fried Rice (Prawn)", "Fried Rice"]);
  });
});

describe("parseStoredCart", () => {
  const now = 1_800_000_000_000;
  it("reads the current format and drops invalid lines", () => {
    const raw = JSON.stringify({ savedAt: now - 1000, lines: [line({}), { key: "x", name: "No item id", diet: "veg", unitPrice: 1, quantity: 1 }, line({ quantity: 0 })] });
    expect(parseStoredCart(raw, now).map((l) => l.key)).toEqual(["dal-fry"]);
  });
  it("accepts the older bare-array format", () => {
    expect(parseStoredCart(JSON.stringify([line({})]), now)).toHaveLength(1);
  });
  it("discards trays older than the time limit, and garbage", () => {
    expect(parseStoredCart(JSON.stringify({ savedAt: now - CART_TTL_MS - 1, lines: [line({})] }), now)).toEqual([]);
    expect(parseStoredCart("{not json", now)).toEqual([]);
    expect(parseStoredCart(null, now)).toEqual([]);
  });
});
