import "server-only";
import { connection } from "next/server";
import { subscriptionActive } from "@shared/lib/subscription";

/**
 * Response for the public menu files (/menu.json, /menu.md, /llms.txt). The proxy skips
 * paths with a file extension, so these check the subscription themselves: with no
 * active subscription they answer 503 like the rest of the site. Open to any site
 * (read-only, public data). Edge-cached for a minute, so a portal edit shows within ~1 min.
 */
export async function publicFeed(body: () => Promise<string>, contentType: string): Promise<Response> {
  await connection();
  if (!(await subscriptionActive())) {
    return new Response("This website has no active subscription.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "3600", "X-Robots-Tag": "noindex" },
    });
  }
  return new Response(await body(), {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=600",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
