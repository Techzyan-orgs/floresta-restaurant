import path from "node:path";
import type { NextConfig } from "next";

// Dish photos uploaded from the admin portal live in Supabase Storage (public bucket "menu-images")
const supabaseOrigin = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : null;
  } catch {
    return null;
  }
})();
const supabaseHost = supabaseOrigin ? new URL(supabaseOrigin).hostname : null;
const isDev = process.env.NODE_ENV === "development";

/**
 * Content-Security-Policy of the public site. The pages are prerendered (Cache
 * Components), so a per-request nonce isn't possible: inline scripts (Next's RSC
 * payload, the pre-paint theme script, JSON-LD) need 'unsafe-inline'. What the
 * policy still does: no script, frame, image or connection from any origin not
 * listed here, no <object>/<base> injection, forms post only to this site, and the
 * site can't be framed. The browser never talks to Supabase from this site (the
 * admin portal is a separate app on its own host); only dish photos load from its
 * storage, so Supabase appears in img-src only.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${supabaseOrigin ? ` ${supabaseOrigin}` : ""}`,
  "font-src 'self'",
  "connect-src 'self' https://challenges.cloudflare.com",
  "frame-src https://challenges.cloudflare.com https://www.google.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

const nextConfig: NextConfig = {
  // The build checks the app without its tests (see tsconfig.build.json)
  typescript: { tsconfigPath: "tsconfig.build.json" },
  poweredByHeader: false,
  images: {
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/menu-images/**" }]
      : [],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Validate instant navigation only where a segment opts in with `export const instant`
    // (the storefront opts in: src/app/page.tsx).
    instantInsights: { validationLevel: "manual-warning" },
  },
  turbopack: {
    // The repository root (npm workspaces): this app imports packages/shared
    root: path.join(__dirname, "../.."),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
