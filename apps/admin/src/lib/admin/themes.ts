/**
 * Admin portal colour themes (CSS: src/app/admin/admin-themes.css). Stored per
 * device in localStorage and applied as <html data-admin-theme="..."> before
 * paint, so it never affects the public website.
 */
export const ADMIN_THEME_KEY = "floresta_admin_theme";

export interface AdminTheme {
  id: string;
  name: string;
  description: string;
  /** Preview chips: [canvas, card, brand, accent], light mode */
  swatch: [string, string, string, string];
  /** Font used for the preview's heading */
  headingFont: "sans" | "serif";
}

export const ADMIN_THEMES: AdminTheme[] = [
  { id: "floresta", name: "Floresta", description: "Clean greys with forest green", swatch: ["#F5F6F7", "#FFFFFF", "#22704A", "#1D6442"], headingFont: "sans" },
  { id: "chili", name: "Chili Red", description: "Crimson red with classic serif headings", swatch: ["#F9FAFB", "#FFFFFF", "#E11D48", "#D97706"], headingFont: "serif" },
  { id: "cafe", name: "Floresta Café", description: "The website's warm cream and serif type", swatch: ["#FAF7F0", "#FFFFFF", "#2C6243", "#A64D2D"], headingFont: "serif" },
  { id: "ocean", name: "Ocean", description: "Slate greys with calm blue", swatch: ["#F8FAFC", "#FFFFFF", "#2563EB", "#0891B2"], headingFont: "sans" },
  { id: "midnight", name: "Midnight", description: "Cool neutrals with indigo", swatch: ["#F7F7FB", "#FFFFFF", "#4F46E5", "#BE185D"], headingFont: "sans" },
  { id: "saffron", name: "Saffron", description: "Warm stone with saffron orange", swatch: ["#FAFAF9", "#FFFFFF", "#C2410C", "#D97706"], headingFont: "sans" },
  { id: "graphite", name: "Graphite", description: "Monochrome, no colour accents", swatch: ["#FAFAFA", "#FFFFFF", "#18181B", "#71717A"], headingFont: "sans" },
];

export const DEFAULT_ADMIN_THEME = "floresta";

/** Inline, pre-paint: applies the saved admin theme (unknown values fall back to the default). */
export const adminThemeScript = `(function(){try{var t=localStorage.getItem("${ADMIN_THEME_KEY}");if(t==="spicy")t="chili";var ok=${JSON.stringify(
  ADMIN_THEMES.map((t) => t.id)
)};document.documentElement.setAttribute("data-admin-theme",ok.indexOf(t)>-1?t:"${DEFAULT_ADMIN_THEME}");}catch(e){}})()`;
