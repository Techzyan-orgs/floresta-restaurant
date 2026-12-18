import type { Metadata, Viewport } from "next";
import type { CSSProperties } from "react";
import { headers } from "next/headers";
import { Fraunces, Inter, Noto_Sans_Bengali, Noto_Sans_Devanagari } from "next/font/google";
import { site } from "@shared/config/site";
import { InlineScript } from "@shared/components/ui/InlineScript";
import { adminThemeScript } from "@/lib/admin/themes";
import { I18nProvider } from "@/lib/i18n/I18nProvider";
import { HTML_LANG } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import "./globals.css";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["SOFT", "opsz"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

/*
 * Bengali and Hindi (the portal's language switcher). Inter and Fraunces have no
 * Bengali or Devanagari letters, so these are added behind them in the font stacks
 * below. Not preloaded: each file has a unicode-range, so a browser downloads it
 * only when the page shows that script (English pages fetch nothing extra).
 */
const notoBengali = Noto_Sans_Bengali({
  subsets: ["bengali"],
  display: "swap",
  preload: false,
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  display: "swap",
  preload: false,
});

/** Latin letters (₹, numbers, dish names) keep Inter / Fraunces; Indic letters fall through to Noto. */
const indicFallback = `${notoBengali.style.fontFamily}, ${notoDevanagari.style.fontFamily}`;
const fontStacks = {
  "--font-inter": `${inter.style.fontFamily}, ${indicFallback}`,
  "--font-fraunces": `${fraunces.style.fontFamily}, ${indicFallback}`,
} as CSSProperties;

/** The admin portal is private: never indexed, never cached by shared caches. */
export const metadata: Metadata = {
  title: { default: `Admin | ${site.name}`, template: `%s | ${site.name} Admin` },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF7F0" },
    { media: "(prefers-color-scheme: dark)", color: "#0E1511" },
  ],
};

/** Light/dark (same key as the public site's toggle) before paint, so there is no flash. */
const themeScript = `(function(){try{var t=localStorage.getItem("floresta_theme");var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d);}catch(e){}})()`;

/**
 * Reads the request headers, so every portal page is rendered per request (never a
 * prerendered shell) and carries the CSP nonce that src/proxy.ts sets.
 */
export default async function RootLayout({ children }: LayoutProps<"/">) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  // The portal language this device chose (the switcher's cookie), so the first render is already in it
  const locale = await getLocale();
  return (
    <html lang={HTML_LANG[locale]} className={`${fraunces.variable} ${inter.variable}`} style={fontStacks} suppressHydrationWarning>
      <head>
        {/* Light/dark + the portal's colour theme (styles only inside .admin-theme), before paint */}
        <InlineScript html={`${themeScript};${adminThemeScript}`} nonce={nonce} />
      </head>
      <body className="min-h-dvh bg-canvas font-sans text-ink antialiased selection:bg-brand selection:text-on-brand">
        <I18nProvider initialLocale={locale}>{children}</I18nProvider>
      </body>
    </html>
  );
}
