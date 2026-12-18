import { describe, expect, it } from "vitest";
import { site } from "@shared/config/site";
import type { Menu } from "@/data/menu/types";
import { llmsTxt, menuJson, menuJsonLd, menuMarkdown, menuSections, priceText } from "@/lib/menuExport";

const menu: Menu = {
  source: "database",
  categories: [
    { id: "soups", name: "Soups", description: "Hot and hearty" },
    { id: "empty", name: "Nothing here" },
    { id: "rice", name: "Rice & Noodles" },
  ],
  items: [
    { id: "s1", categoryId: "soups", name: "Sweet Corn Soup", description: "Creamy", diet: "veg", price: 120, available: true, badges: ["bestseller"] },
    {
      id: "r1",
      categoryId: "rice",
      name: "Fried Rice",
      description: "",
      diet: "veg",
      price: 160,
      available: true,
      variants: [
        { id: "v1", label: "Veg", price: 160, diet: "veg" },
        { id: "v2", label: "Chicken", price: 200, diet: "nonveg" },
      ],
    },
    { id: "r2", categoryId: "rice", name: "Prawn *Special*", description: "", diet: "nonveg", price: 320, available: false, imageUrl: "/x.webp" },
  ],
};

describe("menu export", () => {
  it("keeps menu order and leaves out empty categories", () => {
    expect(menuSections(menu).map((s) => s.id)).toEqual(["soups", "rice"]);
  });

  it("prices options separately", () => {
    expect(priceText(menu.items[1])).toBe("Veg ₹160 · Chicken ₹200");
    expect(priceText(menu.items[0])).toBe("₹120");
  });

  it("JSON has every dish with diet, options, availability and absolute image URLs", () => {
    const j = menuJson(menu);
    const items = j.categories.flatMap((c) => c.items);
    expect(items).toHaveLength(3);
    expect(items[1]).toMatchObject({ diet: ["veg", "nonveg"], options: [{ label: "Veg", price: 160 }, { label: "Chicken", diet: "nonveg" }] });
    expect(items[2]).toMatchObject({ available: false, image: new URL("/x.webp", site.url).toString() });
    expect(j.currency).toBe("INR");
  });

  it("Markdown lists every dish and escapes Markdown in names", () => {
    const md = menuMarkdown(menu);
    expect(md).toContain("## Soups");
    expect(md).toContain("- **Sweet Corn Soup** (Veg, Bestseller): ₹120: Creamy");
    expect(md).toContain("**Prawn \\*Special\\*** (Non-veg, sold out right now): ₹320");
    expect(md).not.toContain("Nothing here");
  });

  it("schema.org Menu uses sections, items and offers", () => {
    const ld = menuJsonLd(menu);
    expect(ld["@type"]).toBe("Menu");
    const [soups, rice] = ld.hasMenuSection;
    expect(soups.hasMenuItem[0]).toMatchObject({ suitableForDiet: "https://schema.org/VegetarianDiet", offers: { price: "120.00", priceCurrency: "INR" } });
    expect(rice.hasMenuItem[0]).not.toHaveProperty("suitableForDiet");
    expect(rice.hasMenuItem[0].offers).toHaveLength(2);
    expect(rice.hasMenuItem[1].offers).toMatchObject({ availability: "https://schema.org/OutOfStock" });
  });

  it("llms.txt links the menu files and states the hours", () => {
    const t = llmsTxt(menu, site.hours);
    expect(t.startsWith(`# ${site.name}\n`)).toBe(true);
    expect(t).toContain(new URL("/menu.md", site.url).toString());
    expect(t).toContain(new URL("/menu.json", site.url).toString());
    expect(t).toContain("3 dishes in 2 categories");
    expect(t).toMatch(/Opening hours: .*am/);
  });
});
