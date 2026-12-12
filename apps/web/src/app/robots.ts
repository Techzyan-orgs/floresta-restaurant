import type { MetadataRoute } from "next";
import { site } from "@shared/config/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // /admin is NOT blocked here on purpose: a blocked page can't be crawled, so search engines would never
    // see its "noindex" and could still list the bare URL. Every admin page sends noindex (meta tag and
    // X-Robots-Tag header, see next.config.ts), which keeps it out of results.
    rules: { userAgent: "*", allow: "/", disallow: ["/api/"] },
    sitemap: new URL("/sitemap.xml", site.url).toString(),
    host: new URL(site.url).host,
  };
}
