import { site, type DayKey, type OpeningHours } from "@shared/config/site";
import { formatINR } from "@shared/lib/format";
import { DAY_LABEL, DAY_ORDER, formatDayHours, groupHours } from "@shared/lib/hours";
import { dietsOf, type Menu, type MenuBadge, type MenuItem } from "@/data/menu/types";

/**
 * The whole menu in forms any search engine, AI agent or app can read without running
 * JavaScript: the /menu page and its schema.org Menu markup, /menu.json, /menu.md and
 * /llms.txt. All of them are built from the same live menu (getMenu), so a change in the
 * admin portal reaches every one of them together. Only what the website already shows.
 */

export const MENU_PATH = "/menu";
const abs = (path: string) => new URL(path, site.url).toString();

const BADGE_LABEL: Record<MenuBadge, string> = {
  "chefs-pick": "Chef's pick",
  bestseller: "Bestseller",
  new: "New",
  spicy: "Spicy",
};

export interface MenuSectionView {
  id: string;
  name: string;
  description?: string;
  items: MenuItem[];
}

/** Categories in menu order with their dishes; empty categories left out. */
export function menuSections(menu: Menu): MenuSectionView[] {
  return menu.categories
    .map((c) => ({ id: c.id, name: c.name, description: c.description || undefined, items: menu.items.filter((i) => i.categoryId === c.id) }))
    .filter((s) => s.items.length > 0);
}

export const dietLabel = (item: Pick<MenuItem, "diet" | "variants">) =>
  dietsOf(item)
    .map((d) => (d === "veg" ? "Veg" : "Non-veg"))
    .join(" / ");

export const badgeLabels = (item: Pick<MenuItem, "badges">) => (item.badges ?? []).map((b) => BADGE_LABEL[b]);

/** "₹180" or "Veg ₹180 · Chicken ₹220" */
export function priceText(item: Pick<MenuItem, "price" | "variants">): string {
  return item.variants?.length ? item.variants.map((v) => `${v.label} ${formatINR(v.price)}`).join(" · ") : formatINR(item.price);
}

/* ---------------------------------------------------------------- JSON */

export function menuJson(menu: Menu) {
  return {
    restaurant: {
      name: site.name,
      description: site.description,
      address: site.contact.addressLines.join(", "),
      phone: [site.contact.phoneE164, site.contact.phone2E164],
      website: site.url,
      menuPage: abs(MENU_PATH),
    },
    currency: site.currency,
    note: "Prices in Indian rupees. Sold-out dishes have available: false. The bill is worked out when the order is placed.",
    categories: menuSections(menu).map((s) => ({
      id: s.id,
      name: s.name,
      ...(s.description ? { description: s.description } : {}),
      items: s.items.map((i) => ({
        id: i.id,
        name: i.name,
        ...(i.description ? { description: i.description } : {}),
        ...(i.portion ? { portion: i.portion } : {}),
        diet: dietsOf(i),
        price: i.price,
        ...(i.variants?.length
          ? { options: i.variants.map((v) => ({ label: v.label, price: v.price, diet: v.diet ?? i.diet })) }
          : {}),
        available: i.available,
        ...(i.badges?.length ? { labels: badgeLabels(i) } : {}),
        ...(i.imageUrl ? { image: abs(i.imageUrl) } : {}),
      })),
    })),
  };
}

/* ------------------------------------------------------------ Markdown */

const mdEscape = (s: string) => s.replace(/([\\`*_[\]<>|#])/g, "\\$1");

export function menuMarkdown(menu: Menu): string {
  const lines = [
    `# ${site.name} menu`,
    "",
    `${site.description}`,
    "",
    `Address: ${site.contact.addressLines.join(", ")}. Phone: ${site.contact.phoneDisplay}, ${site.contact.phone2Display}.`,
    `Menu page: ${abs(MENU_PATH)} · Order online or book a table: ${site.url}`,
    "",
    "Prices in Indian rupees (₹). Veg / Non-veg shows the diet of each dish.",
  ];
  for (const s of menuSections(menu)) {
    lines.push("", `## ${mdEscape(s.name)}`);
    if (s.description) lines.push("", mdEscape(s.description));
    lines.push("");
    for (const i of s.items) {
      const extra = [dietLabel(i), i.portion, ...badgeLabels(i), i.available ? null : "sold out right now"].filter(Boolean).join(", ");
      const desc = i.description ? `: ${mdEscape(i.description)}` : "";
      lines.push(`- **${mdEscape(i.name)}** (${extra}): ${priceText(i)}${desc}`);
    }
  }
  return lines.join("\n") + "\n";
}

/* ------------------------------------------------------------ llms.txt */

/** /llms.txt (llmstxt.org): what Floresta is, and where the full menu and details are. */
export function llmsTxt(menu: Menu, hours: Record<DayKey, OpeningHours>): string {
  const sections = menuSections(menu);
  const dishes = sections.reduce((n, s) => n + s.items.length, 0);
  const c = site.contact;
  return [
    `# ${site.name}`,
    "",
    `> ${site.description} Restaurant in ${c.neighbourhood}, ${c.locality} with dine-in, takeaway and home delivery.`,
    "",
    `Address: ${c.addressLines.join(", ")} (${c.landmark}). Phone: ${c.phoneDisplay}, ${c.phone2Display}.`,
    `Opening hours: ${groupHours(hours)
      .map((g) => `${g.days} ${g.hours}`)
      .join("; ")}.`,
    `Cuisines: Indian, Bengali, Indo-Chinese, tandoor, biryani, desserts, mocktails and coffee. ${dishes} dishes in ${sections.length} categories.`,
    "",
    "## Menu",
    "",
    `- [Full menu with prices (Markdown)](${abs("/menu.md")}): every dish, its price and options, veg or non-veg`,
    `- [Full menu (JSON)](${abs("/menu.json")}): the same menu for apps and agents`,
    `- [Menu page](${abs(MENU_PATH)}): the menu as a web page`,
    "",
    "## Visit, order and book",
    "",
    `- [Website](${site.url}/): order online, book a table or a party`,
    `- [Directions on Google Maps](${c.mapsUrl})`,
    `- [Chat on WhatsApp](https://wa.me/${c.whatsappE164})`,
    `- [${site.guestHouse.name}](${site.guestHouse.url}): rooms in the same building`,
    "",
    "## Optional",
    "",
    `- [Instagram](${c.instagramUrl})`,
    `- [Facebook](${c.facebookUrl})`,
    `- [Cancellation and refunds](${abs("/refund-policy")})`,
    "",
  ].join("\n");
}

/** Full weekly hours, one line per day (for the /menu page footer) */
export const weekHours = (hours: Record<DayKey, OpeningHours>) => DAY_ORDER.map((d) => ({ day: DAY_LABEL[d], hours: formatDayHours(hours[d]) }));

/* ------------------------------------------------------ schema.org Menu */

/** schema.org Menu → MenuSection → MenuItem, with prices as Offers (on the /menu page). */
export function menuJsonLd(menu: Menu) {
  const offer = (price: number, available: boolean, name?: string) => ({
    "@type": "Offer",
    ...(name ? { name } : {}),
    price: price.toFixed(2),
    priceCurrency: site.currency,
    availability: available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
  });
  return {
    "@context": "https://schema.org",
    "@type": "Menu",
    "@id": `${abs(MENU_PATH)}#menu`,
    name: `${site.name} menu`,
    url: abs(MENU_PATH),
    inLanguage: "en-IN",
    mainEntityOfPage: abs(MENU_PATH),
    provider: { "@id": `${site.url}/#restaurant` },
    hasMenuSection: menuSections(menu).map((s) => ({
      "@type": "MenuSection",
      name: s.name,
      ...(s.description ? { description: s.description } : {}),
      hasMenuItem: s.items.map((i) => ({
        "@type": "MenuItem",
        name: i.name,
        ...(i.description ? { description: i.description } : {}),
        ...(i.imageUrl ? { image: abs(i.imageUrl) } : {}),
        ...(dietsOf(i).length === 1 && dietsOf(i)[0] === "veg" ? { suitableForDiet: "https://schema.org/VegetarianDiet" } : {}),
        offers: i.variants?.length
          ? i.variants.map((v) => offer(v.price, i.available && v.available !== false, v.label))
          : offer(i.price, i.available),
      })),
    })),
  };
}
