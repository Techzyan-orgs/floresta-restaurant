import { NextResponse, type NextRequest } from "next/server";
import { site } from "@shared/config/site";
import { inactivePage } from "@shared/lib/inactivePage";
import { subscriptionActive } from "@shared/lib/subscription";
import { SESSION_COOKIE, cookieOptions, sessionExpired, unsealSession } from "@/lib/server/session";

/**
 * Admin portal proxy (every request):
 * 1. Only the portal's own paths exist on this host (/admin, /api/admin, crash reports).
 * 2. Subscription gate (migration 0009): when the platform switches the cafe off,
 *    the portal answers with a "no active subscription" notice.
 * 3. Pages need a valid sign-in (the encrypted session cookie; two-step done):
 *    otherwise the browser goes to the sign-in page. Every API route checks again,
 *    much more thoroughly (lib/server/adminRoute.ts).
 * 4. A strict Content-Security-Policy with a fresh random nonce per request: only
 *    scripts this app sends (and the scripts they load, e.g. Turnstile) can run; no
 *    inline script without the nonce, no eval, no plugins, no framing.
 */
const PUBLIC_PAGES = /^\/admin\/(login|reset)\/?$/;

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isPage = pathname === "/" || pathname === "/admin" || pathname.startsWith("/admin/");
  const isApi = pathname.startsWith("/api/admin/") || pathname === "/api/client-errors";
  const isFramework = pathname.startsWith("/_next") || pathname.startsWith("/__next");
  if (!isPage && !isApi && !isFramework) {
    return new NextResponse("Not found.", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  }

  if (!(await subscriptionActive())) {
    const headers = { "Cache-Control": "no-store", "Retry-After": "3600", "X-Robots-Tag": "noindex" };
    if (isApi) return NextResponse.json({ error: "This portal has no active subscription.", code: "NO_SUBSCRIPTION" }, { status: 503, headers });
    return new NextResponse(inactivePage(site.name), { status: 503, headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
  }

  // Pages behind sign-in: no valid session → the sign-in page (and an unusable cookie is dropped)
  if (isPage && pathname !== "/" && !PUBLIC_PAGES.test(pathname)) {
    const raw = request.cookies.get(SESSION_COOKIE)?.value;
    const session = unsealSession(raw);
    if (!session || sessionExpired(session) || session.mfaPending) {
      const login = new URL("/admin/login", request.url);
      if (pathname !== "/admin") login.searchParams.set("next", `${pathname}${search}`);
      const res = NextResponse.redirect(login, 303);
      if (raw && !session) res.cookies.set(SESSION_COOKIE, "", cookieOptions(0));
      res.headers.set("Cache-Control", "no-store");
      return res;
    }
  }

  // Strict CSP with a per-request nonce (Next.js puts it on its own scripts)
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const csp = contentSecurityPolicy(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

function origin(value: string | undefined): string | null {
  try {
    return value ? new URL(value).origin : null;
  } catch {
    return null;
  }
}

function contentSecurityPolicy(nonce: string): string {
  const isDev = process.env.NODE_ENV === "development";
  const supabase = origin(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const supabaseWs = supabase ? supabase.replace(/^http/, "ws") : null;
  const publicSite = origin(process.env.NEXT_PUBLIC_SITE_URL);
  return [
    "default-src 'self'",
    // 'strict-dynamic': scripts loaded by this app's own (nonced) scripts may run, nothing else
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com${isDev ? " 'unsafe-eval'" : ""}`,
    // Styles keep 'unsafe-inline' for style attributes (charts, components); styles can't run code
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${supabase ? ` ${supabase}` : ""}${publicSite ? ` ${publicSite}` : ""}`,
    "font-src 'self'",
    // The browser talks only to this server, Turnstile, and the live-alert channel (public key, no sign-in token)
    `connect-src 'self' https://challenges.cloudflare.com${supabaseWs ? ` ${supabaseWs}` : ""}`,
    "frame-src https://challenges.cloudflare.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export const config = {
  // Pages and APIs; not build assets or files in public/. Prefetches get the same treatment.
  matcher: ["/((?!_next/static|_next/image|.*\\.[a-zA-Z0-9]+$).*)"],
};
