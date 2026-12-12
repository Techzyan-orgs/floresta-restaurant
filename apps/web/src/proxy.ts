import { NextResponse, type NextRequest } from "next/server";
import { site } from "@shared/config/site";
import { inactivePage } from "@shared/lib/inactivePage";
import { subscriptionActive } from "@shared/lib/subscription";

/**
 * 1. The admin portal is a separate app on its own host (apps/admin). Old links to
 *    /admin on this site are sent there (NEXT_PUBLIC_ADMIN_URL); nothing of the
 *    portal is served here.
 * 2. Subscription gate (migration 0009): every page and API request first checks
 *    that this cafe's subscription is active. When it isn't, the whole website
 *    answers with a "no active subscription" notice instead.
 */
export async function proxy(request: NextRequest) {
  const moved = adminMoved(request);
  if (moved) return moved;

  if (await subscriptionActive()) return NextResponse.next();

  const headers = { "Cache-Control": "no-store", "Retry-After": "3600", "X-Robots-Tag": "noindex" };
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "This website has no active subscription.", code: "NO_SUBSCRIPTION" }, { status: 503, headers });
  }
  return new NextResponse(inactivePage(site.name), { status: 503, headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
}

/** The admin portal lives on its own host: redirect old /admin links there, never serve them here. */
function adminMoved(request: NextRequest): NextResponse | null {
  const { pathname, search } = request.nextUrl;
  if (pathname === "/api/admin" || pathname.startsWith("/api/admin/")) {
    return NextResponse.json({ error: "Not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  if (pathname !== "/admin" && !pathname.startsWith("/admin/")) return null;
  const adminUrl = adminOrigin();
  if (!adminUrl) return new NextResponse("Not found.", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  return NextResponse.redirect(`${adminUrl}${pathname}${search}`, 308);
}

/** NEXT_PUBLIC_ADMIN_URL as a bare origin (https, or http on localhost for development), or null. */
function adminOrigin(): string | null {
  try {
    const u = new URL(process.env.NEXT_PUBLIC_ADMIN_URL ?? "");
    const local = u.hostname === "localhost" || u.hostname.endsWith(".localhost") || u.hostname === "127.0.0.1";
    return u.protocol === "https:" || local ? u.origin : null;
  } catch {
    return null;
  }
}

export const config = {
  // Pages and APIs; not build assets or files in public/
  matcher: ["/((?!_next/static|_next/image|.*\\.[a-zA-Z0-9]+$).*)"],
};
