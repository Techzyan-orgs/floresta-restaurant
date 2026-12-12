"use client";

import { useEffect } from "react";
import { reportClientError } from "@shared/lib/reportError";

/**
 * Last-resort error screen when the root layout itself fails. It replaces the
 * whole document, so it can't rely on the app's stylesheet: inline styles only.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportClientError(error, "global-error");
  }, [error]);

  return (
    <html lang="en-IN">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", fontFamily: "system-ui, sans-serif", background: "#FAF7F0", color: "#1F2A22" }}>
        <main style={{ maxWidth: 420, padding: 32, textAlign: "center" }}>
          <h1 style={{ fontSize: "1.5rem", margin: "0 0 8px" }}>Something went wrong</h1>
          <p style={{ margin: "0 0 20px", color: "#55615a" }}>Please try again in a moment, or call us on +91 96744 68392.</p>
          {error.digest && <p style={{ fontFamily: "monospace", fontSize: 11, color: "#7a857e" }}>Reference: {error.digest}</p>}
          <button
            type="button"
            onClick={reset}
            style={{ border: 0, borderRadius: 12, padding: "10px 20px", background: "#2C6243", color: "#fff", fontWeight: 700, cursor: "pointer" }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
