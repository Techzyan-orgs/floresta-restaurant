"use client";

/**
 * The ONLY way portal pages reach data: same-origin calls to this app's own
 * /api/admin routes. The session cookie is HttpOnly and encrypted, so this code never
 * sees a token; the browser just sends the cookie with same-site requests.
 *
 * Actions (POST) count as activity for the server-side idle lock; reads don't (the
 * idle-lock component sends a heartbeat while someone is using the screen). A signed-out or expired session sends the person to the
 * sign-in page; a locked portal shows the lock screen (IdleLock listens for the event).
 */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string
  ) {
    super(message);
  }
}

export const LOCKED_EVENT = "floresta:locked";

const AUTH_PAGES = /^\/admin\/(login|reset)(\/|$)/;

async function call<T>(method: "GET" | "POST", path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/admin/${path}`, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: method === "POST" ? { "Content-Type": "application/json" } : undefined,
      body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0, "NETWORK");
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (res.ok) return data as T;
  const d = (data ?? {}) as { error?: string; code?: string };
  const code = d.code ?? "ERROR";
  if ((res.status === 401 && (code === "SIGNED_OUT" || code === "MFA_REQUIRED")) && !AUTH_PAGES.test(window.location.pathname)) {
    const next = window.location.pathname + window.location.search;
    // A full page load on purpose: nothing of the signed-out session stays in memory
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/admin/login?next=${encodeURIComponent(next)}`);
  }
  if (res.status === 403 && code === "NOT_MEMBER" && !AUTH_PAGES.test(window.location.pathname)) {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/admin/login?denied=1");
  }
  if (res.status === 423 && code === "LOCKED") window.dispatchEvent(new Event(LOCKED_EVENT));
  throw new ApiError(d.error ?? "Something went wrong. Please try again.", res.status, code);
}

/** Query values: undefined / null / "" are left out. */
function qs(params?: Record<string, string | number | boolean | null | undefined>): string {
  if (!params) return "";
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") u.set(k, String(v));
  const s = u.toString();
  return s ? `?${s}` : "";
}

export function apiGet<T>(path: string, params?: Record<string, string | number | boolean | null | undefined>): Promise<T> {
  return call<T>("GET", path + qs(params), undefined);
}

export function apiPost<T = { ok: true }>(path: string, body?: unknown): Promise<T> {
  return call<T>("POST", path, body);
}
