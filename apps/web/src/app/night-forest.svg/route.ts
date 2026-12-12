import { nightForestSvg } from "@/components/forest/nightForest";

/**
 * The footer's forest silhouette (components/forest/nightForest.ts), generated
 * at build time and served as a static, long-cached file.
 */
export function GET() {
  return new Response(nightForestSvg(), {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    },
  });
}
