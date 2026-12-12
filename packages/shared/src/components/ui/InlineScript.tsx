"use client";

/**
 * Pre-paint inline script without React's dev warning ("Encountered a script tag ...").
 * Next.js guide "Preventing flash before hydration": the server HTML gets a runnable
 * text/javascript script (executes during HTML parsing, before paint); the client render
 * marks it text/plain so React doesn't treat it as a script, and suppressHydrationWarning
 * accepts the type difference. Pass the request's CSP nonce where the page has one (admin portal).
 */
export function InlineScript({ html, nonce }: { html: string; nonce?: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      nonce={nonce}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
