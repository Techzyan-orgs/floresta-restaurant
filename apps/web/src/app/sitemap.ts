import type { MetadataRoute } from "next";
import { site } from "@shared/config/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: site.url,
      changeFrequency: "weekly",
      priority: 1,
      images: site.gallery.map((g) => new URL(g.image, site.url).toString()),
    },
    { url: new URL("/menu", site.url).toString(), changeFrequency: "weekly", priority: 0.9 },
    ...["/privacy", "/terms", "/refund-policy"].map((path) => ({
      url: new URL(path, site.url).toString(),
      changeFrequency: "yearly" as const,
      priority: 0.2,
    })),
  ];
}
