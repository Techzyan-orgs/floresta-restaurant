import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { site } from "@shared/config/site";
import { SEO_DESCRIPTION, SEO_KEYWORDS, SEO_TITLE } from "@/lib/seo";
import { InlineScript } from "@shared/components/ui/InlineScript";
import { StaleAdminSessionCleanup } from "@/components/StaleAdminSessionCleanup";
import "@shared/styles/globals.css";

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

/** Link previews show the dining room (the forest setting is what sets Floresta apart). */
const OG_IMAGE = site.photos.hero.src;

/** Local SEO for Kolkata (src/lib/seo.ts). All of it is standard, visible-to-users metadata. */
export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: SEO_TITLE,
    template: `%s | ${site.name}, Restaurant in ${site.contact.neighbourhood}, ${site.contact.locality}`,
  },
  description: SEO_DESCRIPTION,
  keywords: SEO_KEYWORDS,
  applicationName: site.name,
  category: "restaurant",
  alternates: { canonical: "/" },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  openGraph: {
    type: "website",
    locale: site.locale,
    url: "/",
    siteName: site.name,
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
    images: [{ url: OG_IMAGE, width: 1280, height: 853, alt: `${site.name}, forest-themed restaurant and cafe in ${site.contact.neighbourhood}, ${site.contact.locality}` }],
  },
  twitter: {
    card: "summary_large_image",
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
    images: [OG_IMAGE],
  },
  other: {
    "geo.region": "IN-WB",
    "geo.placename": `${site.contact.neighbourhood}, ${site.contact.locality}`,
    "geo.position": `${site.contact.geo.latitude};${site.contact.geo.longitude}`,
    ICBM: `${site.contact.geo.latitude}, ${site.contact.geo.longitude}`,
  },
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

/**
 * Applies the saved (or system) theme before first paint so there is no flash
 * (DESIGN_SYSTEM §10.3). Kept in sync with THEME_STORAGE_KEY in ThemeToggle.
 */
const themeScript = `(function(){try{var t=localStorage.getItem("floresta_theme");var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d);}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${fraunces.variable} ${inter.variable}`} suppressHydrationWarning>
      <head>
        {/* Light/dark theme before paint */}
        <InlineScript html={themeScript} />
      </head>
      <body className="min-h-dvh bg-canvas font-sans text-ink antialiased selection:bg-brand selection:text-on-brand">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-70 focus:rounded-xl focus:bg-surface focus:px-4 focus:py-2 focus:shadow-raised"
        >
          Skip to content
        </a>
        <StaleAdminSessionCleanup />
        {children}
      </body>
    </html>
  );
}
