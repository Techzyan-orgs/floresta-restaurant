"use client";

/**
 * Sends a browser-side crash (caught by an error boundary) to /api/client-errors,
 * which logs it on the server and raises an operational alert. Fire-and-forget.
 */
export function reportClientError(error: Error & { digest?: string }, source: string) {
  try {
    const body = JSON.stringify({
      source,
      message: String(error?.message ?? error).slice(0, 500),
      digest: error?.digest,
      stack: String(error?.stack ?? "").slice(0, 1500),
      path: window.location.pathname,
    });
    if (!navigator.sendBeacon?.("/api/client-errors", new Blob([body], { type: "application/json" }))) {
      void fetch("/api/client-errors", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => undefined);
    }
  } catch {
    // reporting must never throw
  }
}
