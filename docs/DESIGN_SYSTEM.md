# Floresta — Design System & UI Instructions

| | |
|---|---|
| **Applies to** | Floresta storefront (public website) and Floresta admin portal |
| **Version** | 1.2 — 2026-12-05 (current build: section order, night-sky footer, bookings, Christmas section, admin new order) |
| **Layout reference** | Spicy Garden (`Website_012_Spicy_Garden_03/realdemo-spicy-garden`). **Floresta copies its layout component by component** (§0.0). Only the visual language (colour, type, forest ambience) differs. |
| **Assumed stack** | Next.js (App Router) + Tailwind CSS v4 + `lucide-react` icons + `next/font`. Tokens are plain CSS variables, so they carry over to any stack. |
| **Status** | Binding for every page and component. Change this file first, then the code. |

> **Brand palette confirmed (2026-12-01).** The forest / clay / honey palette in §3 is the approved Floresta palette. Don't substitute other brand colours. Still open: no official logo exists yet, so use the placeholder wordmark in §7.6 until one is supplied. Any future palette change must re-run the contrast checks in §3.5.

---

## 0. Rules for anyone (human or AI) building Floresta UI

0. **Layout parity with Spicy Garden (highest rule).** Every storefront section, its internal arrangement, and every interaction pattern mirror the matching Spicy Garden component (the map in §2.3). That includes the **order tray as a centred modal**, never a side drawer or a bottom sheet. Floresta may change colours, fonts, shapes and add forest ambience on top (§7.5). Any layout change needs the owner's approval first, even if it seems like a UX improvement.
1. **Use semantic tokens only.** Write `bg-surface`, `text-ink`, `border-line`, `bg-brand`, never `bg-white`, `text-gray-900`, `#2C6243` or `bg-forest-600`. Raw palette classes are allowed only where §3.3 says so (always-dark surfaces, illustrations).
2. **Don't double up with `dark:`.** Tokens switch automatically with the theme. A `dark:` class is a smell; use it only for real exceptions (e.g., swapping an image).
3. **No arbitrary values** (`text-[10.5px]`, `py-0.2`, `z-[999]`). Use the scales in §4–§6. The only allowed exceptions:
   - the FSSAI diet marks (§9.9);
   - safe-area padding `pb-[max(…,env(safe-area-inset-bottom))]`;
   - overlay height caps `max-h-[90dvh]` / `max-h-[85dvh]`;
   - the button press `active:scale-[0.98]`;
   - the hours grid `grid-cols-[auto_1fr]`;
   - state selectors such as `has-[:focus-visible]:` and `[&:not([open])]:hidden`.
3a. **Control visibility with a wrapper.** Components set their own `display` (e.g., buttons are `inline-flex`). Without class merging, a `hidden sm:inline-flex` passed into one loses to the component's own class. Wrap the component instead: `<div className="hidden sm:block"><Button/></div>`.
4. **Nothing smaller than 12px**, no tap target smaller than 44×44px, and form inputs are 16px on phones (iOS zooms on smaller) and 14px from `sm` up (`text-base sm:text-sm`), so they match the surrounding form text.
5. **Build components, not copies.** Each recipe in §9 becomes one component with variants (`<Button variant="primary">`). Pages compose components and never re-type class strings.
6. **One accent per view.** The clay accent highlights *one* thing per screen region (an offer, a "Chef's pick"). If everything is highlighted, nothing is.
7. **Accessibility is part of done** (§13). Any PR that fails the checklist in §16 isn't finished.

---

## 1. Brand direction

**Floresta = a cafe in the forest.** Calm, natural, warm and quietly premium. The real cafe is a forest-themed interior with artificial trees and hanging leaves, and the website should feel like stepping under that canopy. Think morning light through leaves, fireflies at night, wooden tables, ceramic cups, fresh herbs. The forest lives in the **frame** of the page (edges, hero, transitions), never on top of the content people need to read (§7.5).

| Personality | Means in UI | Avoid |
|---|---|---|
| **Natural** | Warm paper-white canvas, deep forest greens, earthy clay accent, organic photography | Neon, pure black `#000`, saturated rainbow gradients |
| **Calm** | Generous whitespace, few elements per row, soft shadows, slow and subtle motion | Pulsing badges everywhere, crowded cards, shouty all-caps headlines |
| **Crafted** | Serif display type with character (Fraunces), fine leaf line-art, careful alignment | Clip-art, emoji as icons, stock-photo clichés |
| **Welcoming** | Plain, warm copy; clear prices; obvious next action | Jargon, hidden fees, dark patterns |

**Visual keywords:** canopy · moss · clay · bark · linen · morning light.

**Colour proportion (60/30/10):** about 60% canvas and surfaces (cream/linen), 30% ink and forest greens (text, headers, footer, primary buttons), 10% clay accent and honey highlights.

---

## 2. What we keep from Spicy Garden and what we change

### 2.1 Keep (proven layout and flows)
- **Single-page storefront** with anchor navigation, in this order: navbar → hero → offer banner → (seasonal Christmas section) → highlights → signatures → menu → experiences → gallery → reviews → visit us → footer.
- **Fixed, translucent navbar**: logo, live open/closed status, branch picker, links, cart button with count badge, primary CTA, theme toggle, mobile menu.
- **Hero split layout**: 7/12 copy and 5/12 image, badges above the headline, three CTAs, a proof row (rating, hours) underneath.
- **Menu**: search, diet filter (segmented control), horizontally scrolling category pills, item-card grid (1 → 2 → 3 columns), add button that becomes a quantity stepper.
- **Floating cart bar** once the cart has items, plus a **mobile bottom action bar** (Call / WhatsApp / Menu / Book).
- **Admin shell**: 256px left sidebar on desktop, compact top bar with drawer on mobile, live-status card, sound toggle.
- Light/dark theme with a **no-flash inline script** and persisted preference.

### 2.2 Change (problems found in the reference)
| Spicy Garden pattern | Problem | Floresta rule |
|---|---|---|
| Hard-coded palette classes in every component (`bg-white dark:bg-gray-900`, `text-chili-600`) | Rebranding means editing ~30 files; light and dark drift apart | Semantic CSS-variable tokens (§3.2) |
| Two greens used interchangeably (`garden-*` and `emerald-*`), plus `rose`, `amber` and `bistro` ad hoc | No consistent meaning for colour | Each colour has one job (§3.2, §3.4) |
| Text at 10–11px (`text-[10px]`, `text-[10.5px]`) | Illegible on phones; fails accessibility | Minimum 12px (§4.3) |
| Inputs at `text-sm` (14px) | iOS Safari zooms the page on focus | Inputs are `text-base` (16px) |
| Non-veg shown as a rose/red dot | Not the FSSAI symbol (a brown triangle) | Proper veg/non-veg marks (§9.9) |
| Radii mixed freely (`rounded-xl`/`2xl`/`3xl` on similar elements) | Visual noise | Fixed radius roles (§6.1) |
| `z-40`/`z-50` reused by header, cart bar, drawers and modals | Overlap bugs | z-index scale (§6.4) |
| Infinite `animate-pulse` on several badges | Distracting; ignores reduced-motion settings | Motion rules (§8) |
| Dark mode as the default | Doesn't fit a daylight cafe brand | Follows the system setting; light is the design baseline (§10) |

---

### 2.3 Layout parity map (Spicy Garden → Floresta)
| Spicy Garden component | Floresta component | Notes |
|---|---|---|
| `Navbar` (fixed; logo, status chip, links, cart, **Book Table**, theme, mobile dropdown drawer) | `layout/Navbar` | Same structure; Instagram + Facebook icon buttons added; links are `/#id` via `next/link`; mobile menu drops down below the header |
| `Hero` (badges, gradient headline, motto, **3 CTAs**, proof row; square image card with tag, title and price chip) | `sections/Hero` | Headline "Dine in a forest, …"; image card shows the forest-window illustration; canopy, vines and fireflies added |
| `SpecialOfferBanner` (dark card, tagline, discount, countdown boxes, coupon copy, CTA, dismiss) | `sections/SpecialOfferBanner` | Hidden when there's no active offer |
| `QuickHighlights` (4 USP cards: icon tile, highlight chip, title, text) | `sections/QuickHighlights` | Leaf-shaped icon tiles |
| `MenuSection` (chip header; search + diet toggle; pills with counts; **category accordion cards** with Expand/Collapse All; filtered-category view; bottom notice) | `menu/MenuSection` | Printed-menu viewer appears once menu-card images exist |
| `DishCard` (inset image, tag row, serif name, description, price row, Add → stepper) | `menu/DishCard` | — |
| Dietary preference modal (centred) | `menu/VariantModal` | Centred modal, side-by-side option tiles |
| `Specialties` (left header + "see full menu" link; 3 cards with 16:10 image, badge, variant toggle, price + Add to Order) | `sections/Specialties` | Placed **before** MenuSection. Chef's-pick cards show gallery photos; menu dish cards do not |
| `OccasionsSection` (dark banner with CTAs + portrait card; 4 occasion cards with benefits and "Book for …") | `sections/OccasionsSection` | Larger feature image in the banner |
| `AmbianceGallery` (filter tabs, 4-column grid, hover caption, lightbox) | `sections/AmbianceGallery` | Placeholder tiles until photos exist |
| `ReviewsSection` (left header + Google rating card; 4 review cards) | `sections/ReviewsSection` | Shows an invitation card until real reviews exist |
| `LocationContact` (address card, call/WhatsApp tiles, hours card with Today highlight, Instagram card; 7-col map with overlay card) | `sections/LocationContact` | Instagram + Facebook cards; Google Maps embed from `site.mapEmbedUrl`; contact, phones and hours from `config/site.ts` |
| `Footer` (5 columns: brand, quick links, cuisine highlights, contact & hours; copyright + back to top) | `layout/Footer` | Night sky (`forest/NightSky`) with stars and full, uncropped trees of modest size along the bottom; no canopy edge on top; Instagram + Facebook buttons; seasonal Christmas link |
| `FloatingCartBar` | `cart/FloatingCartBar` | `cart/PairingSpotlight` sits just above it: one strong "goes well with" suggestion for the tray |
| `FloatingActions` (mobile: Call, WhatsApp, Menu, Book) | `layout/FloatingActions` | — |
| `OrderModal` (**centred modal**: tray list, add more, service type, name/phone, address, notes, payment, pinned total) | `cart/OrderModal` | Saves the order to the shared database (`/api/orders`) |
| `ReservationModal` (centred modal booking form → WhatsApp) | `booking/ReservationModal` | Sends to the admin portal (`/api/reservations` → Admin → Bookings, realtime), **not** WhatsApp |
| — | `festive/ChristmasSection` | Floresta-only seasonal section, see §9.24 |

---

## 3. Colour

### 3.1 Brand palettes (raw ramps: referenced by tokens, rarely used directly)

**Forest** (primary: greens of the canopy)
| 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950 |
|---|---|---|---|---|---|---|---|---|---|---|
| `#F1F6F2` | `#DCEADF` | `#B9D5C0` | `#8DC59F` | `#6FAE84` | `#3D7A56` | `#2C6243` | `#234E36` | `#1C3E2B` | `#152F21` | `#0B1D14` |

**Clay** (accent: terracotta pottery)
| 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950 |
|---|---|---|---|---|---|---|---|---|---|---|
| `#FBF3EE` | `#F6E3D7` | `#EDC5AE` | `#E09F7E` | `#D27B55` | `#C2603A` | `#A64D2D` | `#863D25` | `#6B3220` | `#57291C` | `#2F140D` |

**Honey** (ratings, "new", small highlights only)
| 100 | 300 | 500 | 700 | 800 |
|---|---|---|---|---|
| `#FBF0D6` | `#E8B85A` | `#D9A441` | `#B7811A` | `#7A5410` |

**Linen / Bark** (warm neutrals)
| Name | Light-theme use | Hex |
|---|---|---|
| linen-50 | canvas | `#FAF7F0` |
| linen-100 | surface-2 | `#F2EDE2` |
| linen-200 | line | `#E4DED1` |
| bark-400 | line-strong (form borders) | `#948A76` |
| bark-600 | ink-subtle | `#646E61` |
| bark-700 | ink-muted | `#4F5A50` |
| bark-900 | ink | `#1F2A22` |

**Night** (dark-theme neutrals)
| Name | Dark-theme use | Hex |
|---|---|---|
| night-950 | canvas | `#0E1511` |
| night-900 | surface | `#151F19` |
| night-800 | surface-2 | `#1C2821` |
| night-700 | line | `#2A3830` |
| night-500 | line-strong | `#5E7266` |
| night-300 | ink-subtle | `#86938A` |
| night-200 | ink-muted | `#A9B5AC` |
| night-50 | ink | `#ECF1EB` |

### 3.2 Semantic tokens (what components use)

| Token → Tailwind class | Role | Light | Dark |
|---|---|---|---|
| `canvas` → `bg-canvas` | Page background | `#FAF7F0` | `#0E1511` |
| `surface` → `bg-surface` | Cards, inputs, modals | `#FFFFFF` | `#151F19` |
| `surface-2` → `bg-surface-2` | Alternate section band, muted panels, segmented-control track | `#F2EDE2` | `#1C2821` |
| `ink` → `text-ink` | Headings, body text, prices | `#1F2A22` | `#ECF1EB` |
| `ink-muted` → `text-ink-muted` | Descriptions, secondary text | `#4F5A50` | `#A9B5AC` |
| `ink-subtle` → `text-ink-subtle` | Meta, captions, placeholders | `#646E61` | `#86938A` |
| `line` → `border-line` | Dividers, card borders (decorative) | `#E4DED1` | `#2A3830` |
| `line-strong` → `border-line-strong` | Form-field borders, segmented outlines (must be ≥ 3:1) | `#948A76` | `#5E7266` |
| `brand` → `bg-brand` | Primary buttons, active states, selected pills | `#2C6243` | `#6FAE84` |
| `brand-hover` | Hover for `brand` | `#234E36` | `#8DC59F` |
| `on-brand` → `text-on-brand` | Text and icons on `brand` | `#FFFFFF` | `#0B1D14` |
| `brand-text` → `text-brand-text` | Green text links, icons, overlines | `#2C6243` | `#8DC59F` |
| `brand-soft` → `bg-brand-soft` | Tinted chips, icon tiles, selected rows | `#DCEADF` | `#1A2E22` |
| `brand-soft-ink` | Text on `brand-soft` | `#1C3E2B` | `#B9D5C0` |
| `accent` → `bg-accent` | One highlight CTA, offer banner, "Chef's pick" | `#A64D2D` | `#D27B55` |
| `accent-hover` | Hover for `accent` | `#863D25` | `#E09F7E` |
| `on-accent` | Text on `accent` | `#FFFFFF` | `#0E1511` |
| `accent-text` | Clay-coloured text | `#A64D2D` | `#E09F7E` |
| `accent-soft` / `accent-soft-ink` | Tinted clay chip | `#FBF3EE` / `#863D25` | `#2E1C14` / `#EDC5AE` |
| `deep` / `on-deep` | Always-dark surfaces: footer, floating cart bar, image captions | `#152F21` / `#F1F6F2` | `#0B1D14` / `#F1F6F2` |
| `ring` | Focus ring | `#2C6243` | `#8DC59F` |
| `success` / `-soft` / `-ink` | Order placed, "Open now", paid | `#1E6B3E` / `#E3F3E8` / `#1E6B3E` | `#7FD3A0` / `#12291B` / `#7FD3A0` |
| `warning` / `-soft` / `-ink` | Closing soon, pending payment | `#8A5A0B` / `#FDF3DC` / `#8A5A0B` | `#F0C36B` / `#2B2110` / `#F0C36B` |
| `danger` / `-soft` / `-ink` | Errors, destructive actions, cancelled | `#B42318` / `#FDECEA` / `#8F1C13` | `#F07A6E` / `#2D1512` / `#F5A59C` |
| `info` / `-soft` / `-ink` | Neutral notices, "confirmed" | `#1F5A75` / `#E2EFF5` / `#1F5A75` | `#8CC6E0` / `#10232C` / `#8CC6E0` |
| `on-danger` | Text on `danger` buttons | `#FFFFFF` | `#0E1511` |
| `honey-chip` / `honey-chip-ink` | "Bestseller" / "New" chips | `#FBF0D6` / `#7A5410` | `#2E2A15` / `#E8B85A` |
| `star` | Rating stars | `#B7811A` | `#E8B85A` |
| `veg` | Veg mark | `#0B8A2F` | `#3FBF62` |
| `nonveg` | Non-veg mark | `#7B3F00` | `#C98A4B` |

**Why the brand green flips in dark mode:** a deep green button disappears on a near-black canvas. In dark mode the brand becomes a lighter sage with dark text (contrast 6.7:1), keeping the same identity with better legibility.

### 3.3 Where raw palette classes are allowed
- `forest-*` / `clay-*` / `honey-*` in **illustrations, decorative leaf art and gradients** (§7.3).
- Nowhere else. If you need a colour that has no token, add a token here first.

### 3.4 Colour meaning (one job per colour)
| Colour | Means | Never use it for |
|---|---|---|
| Forest / brand | "Do this", "selected", brand identity | Errors or warnings |
| Clay / accent | "Special": offer, chef's pick, the single hero CTA | Errors (the red is `danger`), regular buttons |
| Honey / star | Ratings, "new" tag | Buttons, text paragraphs |
| Success green | A completed state (order placed, paid, open) | Generic buttons (that's brand) |
| Warning | Time-sensitive caution (closing soon, unpaid) | Decoration |
| Danger | Errors, destructive actions, cancelled | Prices, discounts, offers |
| Veg / non-veg | Regulatory diet marks only | Anything else |

Never rely on colour alone: always pair it with an icon or text (e.g., the status dot *and* "Open now").

### 3.5 Verified contrast (WCAG 2.2; ≥ 4.5 text, ≥ 3 UI/graphics)
| Pair | Light | Dark |
|---|---|---|
| ink / canvas | 13.9 | 16.2 |
| ink-muted / canvas | 6.7 | 8.7 |
| ink-subtle / canvas · surface-2 | 5.0 · 4.6 | 5.8 · — |
| ink-subtle / surface | 4.8 | 5.3 |
| on-brand / brand | 7.2 | 6.7 |
| brand-text / canvas | 6.7 | 9.4 |
| on-accent / accent | 5.6 | 5.9 |
| accent-text / canvas | 5.3 | 8.3 |
| brand-soft-ink / brand-soft | 9.5 | — |
| honey-800 / honey-100 | 6.0 | — |
| line-strong / surface · canvas (UI) | 3.4 · 3.2 | 3.3 · 3.6 |
| star / surface · canvas (graphic) | 3.4 · 3.2 | 10.1 (on canvas) |
| danger / surface | 6.6 | 6.8 (on canvas) |
| status ink / status soft (success, warning, danger, info) | 5.7, 5.4, 7.8, 6.4 | 8.6, 9.6, 8.8, 8.7 |
| brand-soft-ink / brand-soft · accent-soft-ink / accent-soft | 9.5 · 7.1 | 9.2 · 10.2 |
| on-deep / deep (footer, cart bar) · at 80% opacity | 13.2 · 8.9 | 16.0 · 10.6 |
| on-accent at 90% opacity / accent (offer banner body) | 4.9 | 5.3 |
| danger button text (white · canvas) / danger | 6.6 | 6.8 |
| veg · non-veg / surface (graphic) | 4.5 · 8.2 | 7.1 · 5.8 |

`line` (1.3:1) is decorative only. Anything a user must *see to operate* (input borders, toggle outlines) uses `line-strong`. Re-run these checks whenever a value changes.

---

## 4. Typography

### 4.1 Typefaces
| Role | Font | Fallback | Why |
|---|---|---|---|
| Display & headings | **Fraunces** (variable; weights 500–700, optical size on, `SOFT` 50) | Georgia, serif | Organic, warm serif with character, the "crafted" side of the brand |
| UI & body | **Inter** (variable; 400–700) | system-ui, sans-serif | Highly legible at small sizes; tabular numbers for prices |
| Codes | `ui-monospace` | — | Order references, coupon codes |

Load both with `next/font/google` (self-hosted, `display: 'swap'`), exposed as `--font-fraunces` and `--font-inter`. No other fonts.

### 4.2 Type scale
| Token / class | Font | Size / line-height (mobile → ≥ md) | Weight | Tracking | Use |
|---|---|---|---|---|---|
| `text-display` | Fraunces | 40/44 → 64/68 | 600 | -0.02em | Hero headline only |
| `text-h1` | Fraunces | 32/38 → 48/54 | 600 | -0.015em | Page title (admin, legal pages) |
| `text-h2` | Fraunces | 28/34 → 40/46 | 600 | -0.01em | Section titles |
| `text-h3` | Fraunces | 22/28 → 28/34 | 600 | -0.01em | Sub-sections, modal titles |
| `text-h4` | Fraunces | 18/24 → 20/26 | 600 | 0 | Card titles, dish names |
| `text-lead` | Inter | 17/28 → 19/30 | 400 | 0 | Hero/section intro paragraph |
| `text-base` | Inter | 16/24 | 400 | 0 | Body, inputs |
| `text-sm` | Inter | 14/20 | 400/500 | 0 | Descriptions, buttons, admin body |
| `text-xs` | Inter | 12/16 | 500/600 | 0.01em | Badges, captions, meta (**minimum size**) |
| `text-overline` | Inter | 12/16 | 600 | 0.14em, UPPERCASE | Eyebrow above section titles |
| `text-price` | Inter | 18/24 (cards) · 24/30 (totals) | 700 | 0, `tabular-nums` | Prices and totals |

### 4.3 Rules
- One `text-display` per page. One `h2` per section.
- Headings: `text-ink`; body: `text-ink-muted`; meta: `text-ink-subtle`.
- Body line length: 45–75 characters (`max-w-prose` or `max-w-2xl`).
- Prices always use `tabular-nums` and the rupee sign with no space: `₹249`. Show paise only when non-zero (`₹249.50`).
- Gradient text is allowed **only** for the highlighted phrase of the hero headline (§9.7).
- Italic Fraunces is allowed for short quotes and the brand tagline, never for whole paragraphs.

---

## 5. Spacing and layout

### 5.1 Spacing
Tailwind's 4px scale. Preferred steps: `1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24`.

| Context | Value |
|---|---|
| Inside chips/badges | `px-2.5 py-1` |
| Inside buttons | `px-5` (default height 44px) |
| Card padding | `p-4` (mobile) → `p-5` (≥ sm); feature cards `p-6` |
| Gap between cards in a grid | `gap-4` → `gap-6` (≥ lg) |
| Stack inside a card | `space-y-2` (text), `mt-4 pt-4` before a footer row |
| Section header → content | `mb-10` → `mb-12` (≥ md) |
| Section vertical padding | `py-16` → `py-24` (≥ md) |
| Hero top padding (below fixed nav) | `pt-28` → `pt-36` (≥ md) |

### 5.2 Containers and grid
- Page container: `mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8` (1280px max).
- Reading container (copy-heavy): `max-w-3xl`.
- 12-column grid on ≥ lg for hero and split sections (`lg:grid-cols-12`).
- Card grids: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` (menu); `sm:grid-cols-2 lg:grid-cols-4` (highlights).
- Admin content: `max-w-screen-2xl`, `px-4 md:px-6 lg:px-8`, `py-6`.

### 5.3 Breakpoints (Tailwind defaults, mobile-first)
`sm 640` · `md 768` · `lg 1024` · `xl 1280` · `2xl 1536`. Design mobile (360–414px) first; check 360, 768, 1024, 1440.

### 5.4 Section rhythm (storefront)
Alternate backgrounds to separate sections without heavy dividers:
`canvas → surface-2 → canvas → surface → …`. Never place two `surface-2` sections back to back. Use at most one decorative leaf element per section.

---

## 6. Shape, depth and layering

### 6.1 Radius roles
| Role | Class | Used on |
|---|---|---|
| Control | `rounded-xl` (12px) | Buttons, inputs, selects, segmented control, small image thumbnails |
| Card | `rounded-2xl` (16px) | Cards, menu items, panels, banners, toasts |
| Panel | `rounded-3xl` (24px) | Modals, drawers, sheets, hero image frame |
| Pill | `rounded-full` | Chips, badges, status pills, avatars, icon buttons |

Nested radius: inner radius = outer radius − padding (e.g., a `rounded-2xl` card with `p-2` holds a `rounded-xl` image).

### 6.2 Borders
- Cards: `border border-line`.
- Form fields: `border border-line-strong`.
- Dividers: `border-t border-line` / `divide-y divide-line`.
- Selected/active: `border-brand` (2px only on selectable tiles).

### 6.3 Shadows (warm, low)
| Token / class | Value (light) | Use |
|---|---|---|
| `shadow-card` | `0 1px 2px rgb(31 42 34 / .06), 0 2px 8px rgb(31 42 34 / .05)` | Resting cards |
| `shadow-raised` | `0 10px 28px -8px rgb(31 42 34 / .16)` | Hovered cards, dropdowns, floating cart bar |
| `shadow-overlay` | `0 24px 64px -12px rgb(11 29 20 / .35)` | Modals, drawers |

In dark mode shadows are almost invisible. Elevation comes from a lighter surface (`surface` on `canvas`, `surface-2` for raised) plus `border-line`. No coloured "glow" shadows.

### 6.4 z-index scale (never use other values)
| Layer | Class | Elements |
|---|---|---|
| Base | `z-0` | Content |
| Raised | `z-10` | Image overlays, sticky table headers |
| Sticky | `z-20` | Sticky category pills (below the header) |
| Header | `z-30` | Navbar, admin top bar |
| Floating | `z-40` | Floating cart bar, mobile bottom bar |
| Overlay | `z-50` | Drawer/sheet + its backdrop, mobile nav drawer |
| Modal | `z-60` | Dialogs (above drawers, e.g., confirm inside cart) |
| Toast | `z-70` | Toasts, live alerts |

Add `--z-*` utilities in the theme (`@theme { --z-index-60: 60; --z-index-70: 70; }`) because Tailwind's default scale stops at 50.

---

## 7. Iconography and imagery

### 7.1 Icons
- `lucide-react` only, stroke width **1.75**, round caps.
- Sizes: 16px (`size-4`) inline/text-sm, 20px (`size-5`) buttons/nav, 24px (`size-6`) feature tiles.
- Icon colour inherits text colour; decorative icons get `aria-hidden="true"`; icon-only buttons need `aria-label`.
- No emoji as UI icons (Spicy Garden's 📍🍽️🛍️ in order summaries become Lucide `MapPin`, `UtensilsCrossed`, `ShoppingBag`).

### 7.2 Photography
- **Style:** natural daylight, warm white balance, real tables (wood, linen, ceramic), visible greenery, shallow depth of field. No harsh flash and no heavily saturated filters.
- **Aspect ratios:** menu item 4:3 · hero 4:5 (≥ lg) / 4:3 (mobile) · gallery 1:1 and 3:4 · category thumb 1:1 · OG image 1200×630.
- **Delivery:** `next/image`, AVIF/WebP, correct `sizes`, blur placeholder; the hero image is the only `priority` image.
- **Text over images:** always add an overlay `bg-gradient-to-t from-deep/80 via-deep/20 to-transparent` and set the text in `text-on-deep`.
- **Missing image:** a `bg-surface-2` tile with a centred `Leaf` icon in `text-ink-subtle`. Never a broken image or a grey box.

### 7.3 Decorative motif
- Thin **leaf / fern line-art** SVGs (1.5px stroke) in `forest-300` at 15–25% opacity (light) or `forest-700` at 30% (dark), placed at section corners.
- Soft organic blobs (`blur-3xl`, `forest-200/30` and `clay-200/25`) behind the hero only.
- Section separator option: a single 24px leaf glyph centred between overline and title.
- Max one motif per section; motifs are `aria-hidden` and `pointer-events-none`.
- The full forest ambience layer (canopy, vines, edges, light, fireflies) is governed by §7.5.

### 7.5 Forest ambience layer
The cafe's artificial-forest interior is the brand's signature, translated into a few reusable pieces (code: `src/components/forest/`).

| Element | Where | What it is | Day (light theme) | Night (dark theme) |
|---|---|---|---|---|
| **Canopy** | Hero top corners, overhanging the navbar | Two branch clusters of stylised leaves in three depth layers | `forest-300` back → `forest-600` front | `forest-900` back → `forest-700` front |
| **Hanging vines** | Hero edges only (≥ md) | Ivy strands of varied length that sway from their top | `forest-500/70` | `forest-700` |
| **Forest window** | Hero figure | Arched "clearing" scene: layered trees, ferns and a bistro table with steaming cup | Sunbeams through the trees | Fireflies, moonlit greens |
| **Falling leaves** | Hero sides | 2–3 leaves drifting down, behind content | yes | yes |
| **Fireflies** | Hero background, footer | Small glowing dots that twinkle | — (hero) | yes; the footer always has them |
| **Leafy edge** | Top of each storefront section after the hero | Rounded foliage silhouette in the section's own background colour, replacing straight section seams | ✓ | ✓ |
| **Night sky** | Footer background | Natural star field (varied size/brightness, faint glow) over a row of whole, uncropped tree silhouettes of modest, varied height; no canopy/treeline edge on the footer's top | ✓ | ✓ |
| **Leaf shapes** | Icon tiles (`leaf-shape`), feature images (`leaf-frame`) | Asymmetric corner radii that read as a leaf | ✓ | ✓ |
| **Sprig ornament** | Before every section overline | 16px leaf glyph | ✓ | ✓ |
| **Leaf to cart** | Add-to-order buttons | A leaf flies from the button to the cart icon | ✓ | ✓ |

**Rules**
1. **Content zones stay clear.** Foliage may overlap the navbar, section edges and image frames, but never body text, prices, buttons or form fields. On phones, the canopy shrinks and the vines are hidden.
2. **Depth through colour.** Use 2–3 shades of `forest-*` (farther = lighter by day, darker by night) plus opacity. Never introduce other greens.
3. **Ambient motion is allowed only here**, and only if it is: slow (sway ≥ 6s per cycle, falling leaf ≥ 18s), small (rotation ≤ 3°, drift ≤ 40px), decorative, `motion-safe` only, and transform/opacity only (GPU-cheap, no layout or filter animation).
4. **Day and night are part of the theme.** Light theme = sunbeams; dark theme = fireflies. Swap them with `dark:` variants on decorative elements (an allowed `dark:` exception).
5. **Budget:** at most one ambience element per section besides the hero and footer, and inline SVG only (no images or libraries). Everything is `aria-hidden` and `pointer-events-none`.
6. **Parallax** (canopy drifting up as you scroll) uses CSS scroll-driven animations where the browser supports them. Elsewhere it simply doesn't move.

### 7.6 Logo usage
Until the real logo exists, use a wordmark: "Floresta" in Fraunces 600 with a small `Leaf` glyph in `brand-text` before it. Clear space = the height of the "F". Minimum height 24px. On images or `deep` surfaces use `on-deep`.

---

## 8. Motion

| Token | Duration | Easing | Use |
|---|---|---|---|
| `fast` | 150ms | `ease-out` | Hover colour, focus ring |
| `base` | 200ms | `cubic-bezier(.2,.8,.2,1)` | Buttons, chips, card lift |
| `slow` | 300ms | `cubic-bezier(.2,.8,.2,1)` | Drawers, sheets, modals, cart bar enter |

- Hover lift for interactive cards: `hover:-translate-y-0.5 hover:shadow-raised`. Press: `active:scale-[0.98]` on buttons only.
- Images on hover: `scale-105` over 500ms max, inside `overflow-hidden`.
- **No infinite animations on content.** Exceptions: the "Open now" dot, which pulses at most 3 times on load (`animate-pulse-3`), and the decorative forest ambience under the limits of §7.5 (sway, twinkle, drift, falling leaves, steam).
- "Leaf to cart": on add, a 20px leaf flies on an arc from the button to the cart icon, turning as it goes (750ms), then disappears. Skipped under reduced motion.
- Wrap all non-essential motion in `motion-safe:`. Under `prefers-reduced-motion`, transitions become instant fades.
- "Added to cart" feedback: the badge scales 1 → 1.2 → 1 once (200ms), the floating bar slides up 8px, and a polite live-region announcement fires (§13).

---

## 9. Component recipes ("div templates")

Each recipe is the **single source of truth** for that component's classes. Implement it once as a component with variants (`class-variance-authority` + `tailwind-merge` recommended) and reuse it.

### 9.1 Page shell
```tsx
<body className="min-h-dvh bg-canvas text-ink font-sans antialiased selection:bg-brand selection:text-on-brand">
  <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-70 rounded-xl bg-surface px-4 py-2 shadow-raised">Skip to content</a>
  <Navbar />
  <main id="main" className="overflow-x-clip">{/* sections */}</main>
  <Footer />
  <FloatingCartBar /> <MobileActionBar />
</body>
```

### 9.2 Section wrapper
```tsx
<section id="menu" aria-labelledby="menu-title"
  className="relative scroll-mt-24 py-16 md:py-24 bg-canvas /* or bg-surface-2 */">
  <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
    {/* SectionHeader + content */}
  </div>
</section>
```

### 9.3 Section header
```tsx
<header className="mx-auto mb-10 max-w-2xl text-center md:mb-12">
  <p className="text-overline text-brand-text">Our menu</p>
  <h2 id="menu-title" className="mt-2 font-display text-h2 text-ink text-balance">Fresh from the forest kitchen</h2>
  <p className="mt-3 text-lead text-ink-muted text-pretty">Seasonal plates, slow coffee and bakes from our oven.</p>
</header>
```
The left-aligned variant (`text-left mx-0`) is used inside split layouts.

### 9.4 Buttons
Base for all: `inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:opacity-50 disabled:pointer-events-none motion-safe:active:scale-[0.98]`

| Variant | Classes (added to base) | Use |
|---|---|---|
| `primary` | `bg-brand text-on-brand shadow-card hover:bg-brand-hover` | Main action (Add, Place order, Explore menu) |
| `accent` | `bg-accent text-on-accent shadow-card hover:bg-accent-hover` | At most one per view (hero "Order now", offer CTA) |
| `secondary` | `bg-surface text-ink border border-line-strong hover:bg-surface-2` | Second action (Book a table) |
| `soft` | `bg-brand-soft text-brand-soft-ink hover:bg-brand-soft/70` | Low-emphasis positive (Add on card, filters) |
| `ghost` | `text-ink-muted hover:text-ink hover:bg-surface-2` | Tertiary, toolbar, "Cancel" |
| `danger` | `bg-danger text-on-danger hover:opacity-90` | Destructive confirm only |
| `link` | `text-brand-text underline-offset-4 hover:underline px-0 h-auto` | Inline links |

| Size | Classes |
|---|---|
| `sm` | `h-9 px-3.5 text-sm` (admin dense tables only; pad the hit area to 44px with `after:` inset or row height) |
| `md` (default) | `h-11 px-5 text-sm` |
| `lg` | `h-12 px-6 text-base` (hero, checkout) |
| `icon` | `size-11 rounded-full` + `aria-label` |

Loading state: keep the width, swap the label for a `Loader2 animate-spin size-4` + `sr-only` "Loading", and set `aria-busy="true"`.

### 9.5 Cards
```tsx
// Base card
<div className="rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">…</div>

// Interactive card (whole card clickable → it's a <a>/<button>, not a div with onClick)
<a className="group block rounded-2xl border border-line bg-surface p-5 shadow-card transition duration-200
              hover:border-brand/40 hover:shadow-raised motion-safe:hover:-translate-y-0.5
              focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">…</a>

// Muted panel (info blocks, summaries)
<div className="rounded-2xl bg-surface-2 p-4 sm:p-5">…</div>

// Feature / highlight card
<div className="rounded-2xl border border-line bg-surface p-6 shadow-card">
  <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-brand-soft text-brand-soft-ink">
    <Coffee className="size-6" aria-hidden />
  </div>
  <h3 className="font-display text-h4 text-ink">Slow-brewed coffee</h3>
  <p className="mt-1.5 text-sm text-ink-muted">Single-origin beans, roasted in small batches.</p>
</div>
```

### 9.6 Navbar
```tsx
<header className="fixed inset-x-0 top-0 z-30 border-b transition duration-200
  data-[scrolled=true]:border-line data-[scrolled=true]:bg-canvas/90 data-[scrolled=true]:backdrop-blur-md data-[scrolled=true]:shadow-card
  data-[scrolled=false]:border-transparent data-[scrolled=false]:bg-canvas/70 data-[scrolled=false]:backdrop-blur-sm">
  <AnnouncementBar />  {/* closure notice, conditional */}
  <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
    <Logo />                                      {/* §7.6 */}
    <StatusPill className="hidden md:inline-flex" /> {/* §9.10 */}
    <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
      <a className="rounded-xl px-3 py-2 text-sm font-medium text-ink-muted hover:bg-surface-2 hover:text-ink aria-[current=true]:text-brand-text">Menu</a>
    </nav>
    <div className="flex items-center gap-1.5">
      <CartButton />   {/* icon button + count badge */}
      <Button variant="primary" size="md" className="hidden sm:inline-flex">Order now</Button>
      <ThemeToggle />
      <MobileMenuButton className="lg:hidden" />
    </div>
  </div>
</header>
```
- Height is 64px. Sections use `scroll-mt-24` so anchors land below the bar.
- Cart count badge: `absolute -top-1 -right-1 min-w-5 h-5 rounded-full bg-accent text-on-accent text-xs font-bold px-1 tabular-nums`.
- Social: Instagram and Facebook icon buttons (`ui/InstagramIcon`, `ui/FacebookIcon`) in the right-hand group; keep gaps tight so nothing wraps at 1024px.
- Links point to `/#section` and use `next/link` (lint rule `no-html-link-for-pages`).
- Mobile menu: dropdown panel under the header (§9.13) with links, status, Call and Order buttons.

### 9.7 Hero
> **Updated (forest ambience, §7.5):** the hero now layers `DappledLight`, `Fireflies` (night), two `CanopyCluster`s, `Vines` (≥ lg, over the figure only) and `FallingLeaves` behind the copy. The figure is an arched `ForestWindow` (`rounded-t-full rounded-b-3xl`) with ivy draped over its frame. The headline is "Dine in a forest, …" (highlighted phrase in gradient). The structure below (7/5 split, badges, two CTAs, proof row) is unchanged. Source of truth: `src/components/sections/Hero.tsx`.

```tsx
<section id="hero" className="relative overflow-hidden bg-canvas pt-28 pb-16 md:pt-36 md:pb-24">
  {/* decorative blobs: aria-hidden pointer-events-none */}
  <div aria-hidden className="pointer-events-none absolute -top-24 left-1/4 size-80 rounded-full bg-forest-200/30 blur-3xl" />
  <div aria-hidden className="pointer-events-none absolute bottom-0 right-0 size-96 rounded-full bg-clay-200/25 blur-3xl" />
  <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
    <div className="space-y-6 text-center lg:col-span-7 lg:text-left">
      <div className="flex flex-wrap justify-center gap-2 lg:justify-start"><Chip tone="brand" icon={Leaf}>Garden cafe · Kolkata</Chip><StatusPill /></div>
      <h1 className="font-display text-display text-ink text-balance">
        Slow mornings, <span className="bg-gradient-to-r from-forest-600 to-clay-500 bg-clip-text text-transparent dark:from-forest-300 dark:to-clay-300">wild flavours.</span>
      </h1>
      <p className="mx-auto max-w-xl text-lead text-ink-muted lg:mx-0">…</p>
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start">
        <Button variant="accent" size="lg">Order now</Button>
        <Button variant="secondary" size="lg">Book a table</Button>
      </div>
      <ProofRow />  {/* stars + rating + review count · hours · location; border-t border-line pt-5 text-sm text-ink-muted */}
    </div>
    <div className="lg:col-span-5">
      <figure className="relative overflow-hidden rounded-3xl border-4 border-surface shadow-overlay">
        <div className="relative aspect-[4/3] lg:aspect-[4/5]">{/* next/image priority fill object-cover */}</div>
        <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-deep/85 to-transparent p-5 text-on-deep">
          <p className="text-overline text-honey-300">Chef's pick</p><p className="font-display text-h4">Wild mushroom toast</p>
        </figcaption>
      </figure>
    </div>
  </div>
</section>
```
Hero CTAs: at most two buttons plus one text link (e.g., WhatsApp). Spicy Garden's three equal-weight buttons compete with each other.

### 9.8 Chips and badges
Base: `inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold`

| Tone | Classes |
|---|---|
| neutral | `bg-surface-2 text-ink-muted` |
| brand | `bg-brand-soft text-brand-soft-ink` |
| accent | `bg-accent-soft text-accent-soft-ink` |
| honey ("New", "Bestseller") | `bg-honey-chip text-honey-chip-ink` |
| success / warning / danger / info | `bg-{tone}-soft text-{tone}-ink` |
| outline | `border border-line-strong text-ink-muted` |

**Filter pill (selectable):** `h-10 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition`, unselected `border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink`, selected `border-brand bg-brand text-on-brand` with `aria-pressed="true"`. A count, if shown, goes in a nested `rounded-full bg-black/10 px-1.5 text-xs tabular-nums`.

### 9.9 Diet marks (FSSAI)
The square outline is part of the symbol. These are the **only** permitted arbitrary values.
```tsx
// Vegetarian: green filled circle in a green square
<span role="img" aria-label="Vegetarian" className="inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] border-veg">
  <span className="size-2 rounded-full bg-veg" />
</span>
// Non-vegetarian: brown filled triangle in a brown square
<span role="img" aria-label="Non-vegetarian" className="inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] border-nonveg">
  <svg viewBox="0 0 10 10" className="size-2.5 fill-nonveg" aria-hidden><path d="M5 1 9.33 9H.67z" /></svg>
</span>
```
Always placed before the dish name. An egg/vegan option, if needed, is a chip ("Contains egg", "Vegan"), never a new colour mark.

### 9.10 Status pill (open / closed)
```tsx
<span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3 py-1 text-xs font-semibold text-ink backdrop-blur-sm">
  <span aria-hidden className="size-2 rounded-full bg-success motion-safe:animate-[pulse_1.5s_ease-in-out_3]" /> {/* bg-warning when closing soon, bg-danger when closed */}
  Open now <span className="font-normal text-ink-subtle">· until 10:30 pm</span>
</span>
```

### 9.11 Menu (mirrors Spicy Garden MenuSection)
- **Header:** centred chip (icon + text), `text-h2` title, lead paragraph.
- **Filters:** a search input (left), with the diet toggle on the right: "All (n)" · "Veg only" · "Non-veg". Below it, a row of horizontally scrolling **category pills with counts**, "All" first.
- **"All" selected:** an info bar with **Expand all (n) / Collapse all**, then one **category accordion card** per category (`rounded-3xl`). The card header shows a thumbnail, serif title, "n dishes" chip, "Starting at ₹x" chip, description, veg/non-veg counts and a "View dishes (n) / Hide dishes" button. When open, it shows a 1/2/3-column grid of dish cards. A search auto-opens matching categories.
- **A category pill selected:** a filter strip ("Filtered category", title with count, description, "← View all category cards"), then the dish grid.
- **Dish card:** `p-4 sm:p-5 rounded-2xl` card with an inset `h-40 sm:h-44 rounded-xl` image, a tag row (diet mark, Bestseller, "Floresta special", Sold out; spicy on the right), serif name, 3-line description, then a `border-t` footer with the price and Add → stepper (or "Added (n) +" for items with options).
- **Bottom notice:** a centred card with an italic serif line and a call-to-order line.

### 9.12 Forms
```tsx
<div className="space-y-1.5">
  <label htmlFor="phone" className="text-sm font-medium text-ink">Mobile number</label>
  <input id="phone" inputMode="tel" autoComplete="tel"
    className="h-11 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-base text-ink placeholder:text-ink-subtle
               transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-ring/30
               aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/20" />
  <p id="phone-hint" className="text-xs text-ink-subtle">We'll send your order updates on WhatsApp.</p>
  <p id="phone-error" role="alert" className="text-xs font-medium text-danger">Enter a 10-digit mobile number.</p>
</div>
```
- Labels are always visible; never use the placeholder as the label.
- Textarea: the same classes with `min-h-28 py-3`. Select: the same with a `ChevronDown` icon positioned at the right.
- Search input: leading `Search` icon (`absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-ink-subtle`), `pl-10`, and a clear button on the right when there is a value.
- Radio/checkbox tiles (order type, payment mode): `rounded-2xl border border-line bg-surface p-4`; selected `border-2 border-brand bg-brand-soft/40`; native input visually hidden but focusable.
- Error summary at the top of long forms (checkout) with links to the fields.

### 9.13 Overlays: centred modals only (layout parity)
Every storefront overlay is a **centred modal**, as in Spicy Garden: the order tray, the variant/preference picker, the reservation form, and the gallery lightbox (full-screen dark). Use native `<dialog>` (focus trap, Escape, focus restore). The panel is `w-[calc(100%-1.5rem)] max-w-lg max-h-[92dvh] rounded-3xl border border-line bg-surface shadow-overlay`, centred with a dark blurred backdrop (`dialog::backdrop`). The header has an icon tile + serif title, the body scrolls, and the footer is pinned for totals and actions. Side drawers and bottom sheets are **not used** on the storefront. The mobile navigation is a dropdown panel under the header (Spicy Garden pattern).

### 9.14 Floating cart bar
```tsx
<div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-3 sm:bottom-6">
  <button onClick={openCart}
    className="pointer-events-auto flex w-full max-w-lg items-center justify-between gap-3 rounded-2xl bg-deep p-2.5 pl-3 text-on-deep shadow-raised ring-1 ring-white/10 transition hover:ring-white/20">
    <span className="flex items-center gap-3">
      <span className="relative flex size-10 items-center justify-center rounded-xl bg-accent text-on-accent"><ShoppingBag className="size-5" aria-hidden /></span>
      <span className="text-left"><span className="block text-price tabular-nums">₹798</span><span className="block text-xs opacity-80">3 items · View cart</span></span>
    </span>
    <span className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-surface px-4 text-sm font-semibold text-ink">Checkout <ArrowRight className="size-4" aria-hidden /></span>
  </button>
</div>
```
It is hidden when the cart is empty or open. It sits above the mobile action bar (`bottom-20`) on phones.

### 9.15 Mobile action bar (< sm)
`fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 gap-1 border-t border-line bg-canvas/95 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-lg sm:hidden`
- Items: `flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold text-ink-muted hover:bg-surface-2`.
- The last item (Order) is filled: `bg-brand text-on-brand`.
- Add `pb-24 sm:pb-0` to the footer so content isn't hidden behind the bar.

### 9.16 Offer banner
```tsx
<aside aria-label="Current offer" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
  <div className="relative flex flex-col items-center gap-4 overflow-hidden rounded-2xl bg-accent p-5 text-on-accent sm:flex-row sm:justify-between sm:p-6">
    <div><p className="text-overline opacity-90">This weekend</p><p className="font-display text-h3">20% off all brunch plates</p><p className="text-sm opacity-90">Use code <code className="rounded-md bg-black/15 px-1.5 py-0.5 font-mono">FOREST20</code> · ends Sun 4 pm</p></div>
    <Button className="bg-surface text-ink hover:bg-surface-2">Claim offer</Button>
  </div>
</aside>
```
Only one offer banner at a time. A countdown, if any, is plain text updated each minute (not each second).

### 9.17 Review card
`rounded-2xl border border-line bg-surface p-6 shadow-card`: stars row (`size-4 fill-star text-star`, plus `sr-only` "Rated 5 out of 5") → quote in `text-base text-ink` (Fraunces italic optional for a short quote) → `mt-4 flex items-center gap-3` with an avatar initial (`size-9 rounded-full bg-brand-soft text-brand-soft-ink text-sm font-semibold`), name `text-sm font-semibold`, date `text-xs text-ink-subtle`. Show the source ("Google") as an outline chip.

### 9.18 Gallery tile
`group relative overflow-hidden rounded-2xl bg-surface-2`, image `object-cover motion-safe:group-hover:scale-105 duration-500`. Use a CSS-columns masonry layout (`columns-2 gap-4 md:columns-3 [&>*]:mb-4`). Clicking opens a lightbox modal with the image, its caption and prev/next buttons (arrow keys work too).

### 9.19 Visit us (location and hours)
A two-column split (`lg:grid-cols-2 gap-8`).
- **Left card:** address (`MapPin`), phone (`Phone`, `tel:` link), WhatsApp, and an hours table (`dl` with `grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm`; today's row in `font-semibold text-ink` plus a brand chip "Today").
- **Right:** Google Maps embed (`site.mapEmbedUrl`, `loading="lazy"`) in a `rounded-2xl overflow-hidden border border-line`.
- **Current details** (source of truth `src/config/site.ts`): EB-6, Deshbandhu Nagar, Baguiati, Kolkata, West Bengal 700059 · 9674468392 (main + WhatsApp) and 7003732687 · 11 am – 11 pm every day. Hours shown on the site come from Admin → Timings.

### 9.20 Footer (always dark)
`bg-deep text-on-deep/80 pt-16 pb-24 sm:pb-10`
- Grid: `grid gap-10 md:grid-cols-2 lg:grid-cols-5`. The brand column is `lg:col-span-2` (wordmark in `on-deep`, tagline, social icon buttons `size-10 rounded-full bg-white/5 hover:bg-white/10`).
- Link columns: titles `text-overline text-on-deep`, links `text-sm hover:text-on-deep`.
- Bottom row: `mt-12 border-t border-white/10 pt-6 text-xs` with ©, legal links and the FSSAI licence number.
- Background: `NightSky` (stars + whole trees along the bottom, `aria-hidden`). Trees are never cropped and never dominate; no leafy edge on top of the footer.
- Social: Instagram + Facebook buttons. During the Christmas season a `ChristmasFooterLink` to `/#christmas` appears.

### 9.21 Feedback: toast, empty, loading, error
- **Toast:** `fixed bottom-24 left-1/2 z-70 -translate-x-1/2 sm:bottom-6 sm:left-auto sm:right-6 sm:translate-x-0 flex items-center gap-3 rounded-2xl bg-deep px-4 py-3 text-sm text-on-deep shadow-raised`. Uses `role="status"`; auto-dismisses after 4s and stays while hovered or focused.
- **Empty state:** centred `py-16`, icon tile `size-14 rounded-2xl bg-surface-2 text-ink-subtle`, `text-h4` title, `text-sm text-ink-muted` text, one action.
- **Skeleton:** `animate-pulse rounded-xl bg-surface-2` blocks matching the final layout (card image 4:3, two text lines, a price row). Never show spinners for whole sections.
- **Inline error:** `rounded-2xl border border-danger/30 bg-danger-soft p-4 text-sm text-danger-ink` with an `AlertCircle` icon and a retry button.

### 9.22 Checkout specifics
- Order summary lines: `flex justify-between text-sm` with name ×qty on the left and the price `tabular-nums` on the right. Then a `border-t border-line pt-3` block for Subtotal, Discount (`text-success-ink`, shown as "−₹50"), Taxes, and Total (`text-price text-ink`).
- **Prices shown are previews; the order confirmation uses the totals returned by the database** (ADR-001 §4.6). Never display a client-computed total as final.
- Success screen: `CheckCircle2` in a `size-16 rounded-full bg-success-soft text-success` tile, the order reference in a mono chip (`font-mono text-sm bg-surface-2 rounded-lg px-2 py-1`), an ETA card, and a summary.

### 9.23 Admin portal
- **Shell:** `flex h-dvh bg-canvas`.
  - Sidebar: `hidden md:flex w-64 shrink-0 flex-col border-r border-line bg-surface p-4`.
  - Content: `flex-1 overflow-y-auto`, with a top bar `sticky top-0 z-30 h-14 border-b border-line bg-canvas/90 backdrop-blur`.
- **Nav item:** `flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium text-ink-muted hover:bg-surface-2 hover:text-ink`; active `bg-brand-soft text-brand-soft-ink` with `aria-current="page"`. The count badge is a `rounded-full bg-accent text-on-accent text-xs px-2`.
- **Density:** body `text-sm`, cards `p-4`, gaps `gap-4`. Fraunces only for page titles (`text-h3`) and stat numbers.
- **Stat card:** a base card with a label in `text-xs font-semibold uppercase tracking-wide text-ink-subtle`, the value `font-display text-h2 tabular-nums`, and a delta chip (success or danger tone with an arrow icon).
- **Table:** wrapper `overflow-x-auto rounded-2xl border border-line bg-surface`; `th` `bg-surface-2 text-left text-xs font-semibold uppercase tracking-wide text-ink-subtle px-4 py-3`; `td` `px-4 py-3 text-sm border-t border-line`; row hover `hover:bg-surface-2/60`; numbers right-aligned and `tabular-nums`.
- **Order board:** columns per status, `grid gap-4 lg:grid-cols-4`, each column `rounded-2xl bg-surface-2 p-3`.
  - Order cards are base cards showing the ref (mono), time ago, items, total and actions.
  - A new order gets `ring-2 ring-accent` for 10s, plus a sound if enabled and a `role="status"` announcement.

**Order status → colour (used everywhere: admin, customer tracking, notifications)**
| Status | Chip tone | Icon |
|---|---|---|
| pending | warning | `Clock` |
| confirmed | info | `CheckCircle2` |
| preparing | accent | `ChefHat` |
| ready | brand | `BellRing` |
| out for delivery (if enabled) | info | `Bike` |
| completed | neutral | `Check` |
| cancelled | danger | `XCircle` |

- **New order (staff):** "New order" button on Orders opens `admin/NewOrderModal`, a centred modal (item picker + tray) for walk-in/phone orders. Grid columns use `minmax(0,1fr)` and children `min-w-0` so long names never overflow.
- **Bookings page:** `/admin/bookings` lists table requests from the storefront, updated live (realtime event `booking`); the sidebar Bookings item shows a pending-count badge.
- **Subscription gate:** if the platform-controlled subscription flag is off, `src/proxy.ts` replaces the whole site with a "no active subscription" page. Only the platform owner can change that flag; the cafe admin UI never exposes it.

The list of statuses comes from the cafe's workflow configuration in the database (ADR-001 §6). Unknown statuses render as a neutral chip with the raw label; they must never crash the page.

### 9.24 Seasonal section: Christmas & New Year (`festive/ChristmasSection`)
- **Same page, not a new route.** Rendered on the homepage as `#christmas` after the offer banner, only between `christmas.showFrom` and `showUntil` (IST). Dates, year, occasion and pick categories live in `src/config/festive.ts`; update them yearly. Season check is the cached `christmasSeason()` (`"use cache"`, `cacheLife("hours")`).
- **Must not repeat the hero.** It is a festive panel, not a second hero:
  - Panel: red → green festive gradient, fairy-light string along the top, gentle snow (`animate-snow`, starts at `opacity-0`, `motion-safe`).
  - Left (lg:col-span-6): overline, headline, short copy, CTAs (book a party, see festive picks).
  - Middle (lg:col-span-4): the four key dates as calendar tiles in a 2×2 grid; each tile is a `BookButton` that opens the reservation modal with the Christmas occasion pre-selected.
  - Right (lg:col-span-2, `hidden lg:block`): realistic, full decorated Christmas tree with gifts on a transparent background (`/images/festive/christmas-tree-full.webp`, Pixabay Content License, no attribution needed; source in `CREDITS.txt` beside it) standing on the panel's bottom edge over a warm radial glow and a soft shadow ellipse, so it looks lit by the fairy lights.
  - Below the panel: three cards — party ideas, festive picks (one dish from each `pickCategories` category), FAQ (`<details>`).
- **SEO:** visible text only (no hidden keywords); FAQPage JSON-LD from the FAQ; `generateMetadata` adds seasonal description/keywords while in season.
- Seasonal colours (festive red, gold) are an allowed exception to §3 inside this section only.

---

## 10. Theme implementation

### 10.1 Behaviour
- Default follows the operating-system setting (`prefers-color-scheme`); the user's choice is stored in `localStorage['floresta_theme']` as `'light' | 'dark'`.
- An inline script in `<head>` sets `class="dark"` on `<html>` **before first paint** (no flash), as Spicy Garden does.
- `<meta name="theme-color">`: light `#FAF7F0`, dark `#0E1511`.
- `color-scheme: light` / `dark` is set per theme so native controls and scrollbars match.
- The theme toggle is an icon button (`Sun`/`Moon`) with `aria-label="Switch to dark theme"` (or light), placed in the navbar and the admin top bar.

### 10.2 `globals.css` (Tailwind v4)
```css
@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));

:root {
  color-scheme: light;
  --canvas:#FAF7F0; --surface:#FFFFFF; --surface-2:#F2EDE2;
  --ink:#1F2A22; --ink-muted:#4F5A50; --ink-subtle:#646E61;
  --line:#E4DED1; --line-strong:#948A76;
  --brand:#2C6243; --brand-hover:#234E36; --on-brand:#FFFFFF; --brand-text:#2C6243;
  --brand-soft:#DCEADF; --brand-soft-ink:#1C3E2B;
  --accent:#A64D2D; --accent-hover:#863D25; --on-accent:#FFFFFF; --accent-text:#A64D2D;
  --accent-soft:#FBF3EE; --accent-soft-ink:#863D25;
  --deep:#152F21; --on-deep:#F1F6F2; --ring:#2C6243;
  --success:#1E6B3E; --success-soft:#E3F3E8; --success-ink:#1E6B3E;
  --warning:#8A5A0B; --warning-soft:#FDF3DC; --warning-ink:#8A5A0B;
  --danger:#B42318;  --danger-soft:#FDECEA;  --danger-ink:#8F1C13;
  --info:#1F5A75;    --info-soft:#E2EFF5;    --info-ink:#1F5A75;
  --star:#B7811A; --veg:#0B8A2F; --nonveg:#7B3F00;
  --shadow-card: 0 1px 2px rgb(31 42 34 / .06), 0 2px 8px rgb(31 42 34 / .05);
  --shadow-raised: 0 10px 28px -8px rgb(31 42 34 / .16);
  --shadow-overlay: 0 24px 64px -12px rgb(11 29 20 / .35);
}

.dark {
  color-scheme: dark;
  --canvas:#0E1511; --surface:#151F19; --surface-2:#1C2821;
  --ink:#ECF1EB; --ink-muted:#A9B5AC; --ink-subtle:#86938A;
  --line:#2A3830; --line-strong:#5E7266;
  --brand:#6FAE84; --brand-hover:#8DC59F; --on-brand:#0B1D14; --brand-text:#8DC59F;
  --brand-soft:#1A2E22; --brand-soft-ink:#B9D5C0;
  --accent:#D27B55; --accent-hover:#E09F7E; --on-accent:#0E1511; --accent-text:#E09F7E;
  --accent-soft:#2E1C14; --accent-soft-ink:#EDC5AE;
  --deep:#0B1D14; --on-deep:#F1F6F2; --ring:#8DC59F;
  --success:#7FD3A0; --success-soft:#12291B; --success-ink:#7FD3A0;
  --warning:#F0C36B; --warning-soft:#2B2110; --warning-ink:#F0C36B;
  --danger:#F07A6E;  --danger-soft:#2D1512;  --danger-ink:#F5A59C;
  --info:#8CC6E0;    --info-soft:#10232C;    --info-ink:#8CC6E0;
  --star:#E8B85A; --veg:#3FBF62; --nonveg:#C98A4B;
  --shadow-card: 0 1px 2px rgb(0 0 0 / .3);
  --shadow-raised: 0 10px 28px -8px rgb(0 0 0 / .5);
  --shadow-overlay: 0 24px 64px -12px rgb(0 0 0 / .6);
}

/* Semantic tokens → utilities (bg-canvas, text-ink, border-line, ...) */
@theme inline {
  --color-canvas: var(--canvas); --color-surface: var(--surface); --color-surface-2: var(--surface-2);
  --color-ink: var(--ink); --color-ink-muted: var(--ink-muted); --color-ink-subtle: var(--ink-subtle);
  --color-line: var(--line); --color-line-strong: var(--line-strong);
  --color-brand: var(--brand); --color-brand-hover: var(--brand-hover); --color-on-brand: var(--on-brand);
  --color-brand-text: var(--brand-text); --color-brand-soft: var(--brand-soft); --color-brand-soft-ink: var(--brand-soft-ink);
  --color-accent: var(--accent); --color-accent-hover: var(--accent-hover); --color-on-accent: var(--on-accent);
  --color-accent-text: var(--accent-text); --color-accent-soft: var(--accent-soft); --color-accent-soft-ink: var(--accent-soft-ink);
  --color-deep: var(--deep); --color-on-deep: var(--on-deep); --color-ring: var(--ring);
  --color-success: var(--success); --color-success-soft: var(--success-soft); --color-success-ink: var(--success-ink);
  --color-warning: var(--warning); --color-warning-soft: var(--warning-soft); --color-warning-ink: var(--warning-ink);
  --color-danger: var(--danger); --color-danger-soft: var(--danger-soft); --color-danger-ink: var(--danger-ink);
  --color-info: var(--info); --color-info-soft: var(--info-soft); --color-info-ink: var(--info-ink);
  --color-star: var(--star); --color-veg: var(--veg); --color-nonveg: var(--nonveg);
  --shadow-card: var(--shadow-card); --shadow-raised: var(--shadow-raised); --shadow-overlay: var(--shadow-overlay);
  --font-display: var(--font-fraunces), Georgia, serif;
  --font-sans: var(--font-inter), system-ui, sans-serif;
}

/* Raw ramps (illustration / decoration only, §3.3) */
@theme {
  --color-forest-50:#F1F6F2; --color-forest-100:#DCEADF; --color-forest-200:#B9D5C0; --color-forest-300:#8DC59F;
  --color-forest-400:#6FAE84; --color-forest-500:#3D7A56; --color-forest-600:#2C6243; --color-forest-700:#234E36;
  --color-forest-800:#1C3E2B; --color-forest-900:#152F21; --color-forest-950:#0B1D14;
  --color-clay-50:#FBF3EE; --color-clay-100:#F6E3D7; --color-clay-200:#EDC5AE; --color-clay-300:#E09F7E;
  --color-clay-400:#D27B55; --color-clay-500:#C2603A; --color-clay-600:#A64D2D; --color-clay-700:#863D25;
  --color-clay-800:#6B3220; --color-clay-900:#57291C; --color-clay-950:#2F140D;
  --color-honey-100:#FBF0D6; --color-honey-300:#E8B85A; --color-honey-500:#D9A441; --color-honey-700:#B7811A; --color-honey-800:#7A5410;
  --z-index-60: 60; --z-index-70: 70;
}

/* Type scale utilities */
@utility text-display { font-family: var(--font-display); font-weight: 600; font-size: 2.5rem; line-height: 2.75rem; letter-spacing: -0.02em;
  @media (width >= 48rem) { font-size: 4rem; line-height: 4.25rem; } }
@utility text-h1 { font-family: var(--font-display); font-weight: 600; font-size: 2rem; line-height: 2.375rem; letter-spacing: -0.015em;
  @media (width >= 48rem) { font-size: 3rem; line-height: 3.375rem; } }
@utility text-h2 { font-family: var(--font-display); font-weight: 600; font-size: 1.75rem; line-height: 2.125rem; letter-spacing: -0.01em;
  @media (width >= 48rem) { font-size: 2.5rem; line-height: 2.875rem; } }
@utility text-h3 { font-family: var(--font-display); font-weight: 600; font-size: 1.375rem; line-height: 1.75rem; letter-spacing: -0.01em;
  @media (width >= 48rem) { font-size: 1.75rem; line-height: 2.125rem; } }
@utility text-h4 { font-family: var(--font-display); font-weight: 600; font-size: 1.125rem; line-height: 1.5rem;
  @media (width >= 48rem) { font-size: 1.25rem; line-height: 1.625rem; } }
@utility text-lead { font-size: 1.0625rem; line-height: 1.75rem; @media (width >= 48rem) { font-size: 1.1875rem; line-height: 1.875rem; } }
@utility text-overline { font-size: 0.75rem; line-height: 1rem; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase; }
@utility text-price { font-size: 1.125rem; line-height: 1.5rem; font-weight: 700; font-variant-numeric: tabular-nums; }

@layer base {
  html { scroll-behavior: smooth; -webkit-text-size-adjust: 100%; }
  @media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
  body { background: var(--canvas); color: var(--ink); }
  :focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }
}
@utility no-scrollbar { scrollbar-width: none; &::-webkit-scrollbar { display: none; } }
```
If the project uses Tailwind v3 instead, put the same variables in `globals.css` and map them in `tailwind.config` (`colors: { canvas: 'var(--canvas)', … }`, `darkMode: 'class'`).

### 10.3 Anti-flash script (in `<head>`, before any CSS-dependent paint)
```html
<script>
try{var t=localStorage.getItem('floresta_theme');var d=t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches;
document.documentElement.classList.toggle('dark',d);}catch(e){}
</script>
```
Add `suppressHydrationWarning` on `<html>`.

---

## 11. Page blueprints

### 11.1 Storefront (single page, top to bottom) — same order as Spicy Garden
Navbar → Hero → SpecialOfferBanner → ChristmasSection (in season only) → QuickHighlights → Specialties → MenuSection → OccasionsSection → AmbianceGallery → ReviewsSection → LocationContact → FloatingCartBar → FloatingActions (mobile) → Footer, plus the OrderModal and ReservationModal. Section ids match Spicy Garden: `#hero #specialties #menu #occasions #gallery #reviews #location`, plus `#christmas` in season. (Owner-approved deviation: Specialties comes before Menu.) There is no separate `/christmas` page. Component-level layout is in the parity map (§2.3).

### 11.2 Other storefront routes
`/order/[ref]` (order tracking: status timeline with the §9.23 colours), `/privacy`, `/terms`, `/refund-policy`, and a 404 page (empty-state recipe + "Back to menu"). Each one uses the page shell, a `text-h1` title and a reading container.

### 11.3 Admin portal routes (same as Spicy Garden's feature set)
Login (centred card `max-w-sm`, wordmark above) · Dashboard (stat cards + live orders) · Orders (board/table toggle) · Menu (table + item editor in a drawer) · Categories · Offers · Bookings · Timings & closure · Branches (if multi-branch) · Staff · WhatsApp · Security (MFA). Every page follows the same structure: `text-h3` title + description + primary action on the right, then content cards.

---

## 12. Responsive rules
- Mobile first: build for 360px, then enhance.
- Touch targets are at least 44×44px; leave 8px between adjacent targets.
- Fixed and sticky elements respect `env(safe-area-inset-*)`.
- Use `dvh` units for full-height overlays (not `vh`).
- No horizontal page scroll at any width. Horizontal scrolling is allowed only in pill rows and carousels, with a visible partial item as an affordance.
- Images always have a defined aspect ratio, so nothing shifts while loading (CLS < 0.1).
- Tables in the admin scroll horizontally inside their card. On < md, important tables switch to stacked cards.

---

## 13. Accessibility (WCAG 2.2 AA)
- Contrast as in §3.5. Focus is always visible (`ring-2 ring-ring` + offset).
- Semantic landmarks: `header`, `nav[aria-label]`, `main#main`, `footer`; one `h1` per page, with headings in order.
- Interactive elements are `<button>` or `<a>` (never a clickable `div`). Icon buttons have `aria-label`.
- Cart updates, order status changes and new-order alerts are announced through a polite live region (`aria-live="polite"`). Errors use `role="alert"`.
- Dialogs use native `<dialog>` or proper `aria-modal`, trap focus and restore it on close.
- Forms: visible labels, `autocomplete`, `inputMode`, errors linked with `aria-describedby`, and focus moves to the first error on submit.
- Diet marks, ratings and status dots all have text equivalents.
- All motion respects `prefers-reduced-motion`.
- Content works at 200% zoom and with 120% text spacing.

---

## 14. Content and formatting
- **Voice:** warm, short, concrete. "Your order is being prepared" rather than "Order status: PREPARING".
- **Currency:** `₹1,249` (Indian digit grouping via `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })`, with fractions only when non-zero).
- **Time:** `10:30 pm`, `Mon–Fri`. **Dates:** `Sun, 7 Dec`. Use the cafe's timezone from the database, not the browser's.
- **Order reference:** prefix + number (`FL-128`) in monospace.
- **Phone:** display `+91 98765 43210`; link `tel:+919876543210`.
- Button labels are verbs: "Add", "Place order", "Book a table", never "Submit" or "Click here".
- Sentence case everywhere except overlines.

---

## 15. Anti-patterns (rejected in review)
- Raw colours or palette shades in components, or `dark:` duplicates (§0).
- Text below 12px; inputs below 16px.
- More than one accent element in a viewport region; more than two hero CTAs.
- Gradient backgrounds on cards or buttons (only the hero phrase and decorative blobs may use gradients).
- Emoji as icons; coloured "glow" shadows.
- Spinners for whole sections (use skeletons); infinite animations.
- Modals for the cart on mobile (use a sheet); popups that cover content on first visit.
- A client-computed total shown as the final order total (ADR-001 §4.6).

---

## 16. Definition of done for UI work (PR checklist)
- [ ] Uses only tokens and recipes from this file; no arbitrary values (except diet marks).
- [ ] Checked in light **and** dark at 360px, 768px, 1024px and 1440px.
- [ ] Keyboard-only walkthrough works; focus is visible and in a logical order; Escape closes overlays.
- [ ] Screen-reader labels are present for icon buttons, diet marks, ratings, status and live updates.
- [ ] Any **new** colour pair or opacity passes contrast (≥ 4.5 text, ≥ 3 UI) and is added to §3.5. Text at reduced opacity (`opacity-90`, `/80`) is only used where §3.5 lists it.
- [ ] Images have dimensions/aspect ratios and `sizes`; the hero is the only priority image; Lighthouse performance ≥ 90 and CLS < 0.1 on mobile.
- [ ] Reduced-motion mode checked.
- [ ] Copy follows §14.
