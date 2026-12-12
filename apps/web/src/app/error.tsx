"use client";

import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { site } from "@shared/config/site";
import { reportClientError } from "@shared/lib/reportError";

/** Branded error screen for any page (storefront, legal pages, admin portal). */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportClientError(error, "error-boundary");
  }, [error]);

  return (
    <main id="main" className="flex min-h-dvh items-center justify-center bg-canvas p-6">
      <div role="alert" className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 text-center shadow-card">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-danger-soft text-danger-ink">
          <AlertTriangle className="size-7" aria-hidden />
        </div>
        <h1 className="mt-4 font-display text-2xl font-bold text-ink">Something went wrong</h1>
        <p className="mt-2 text-sm text-ink-muted">
          Please try again. If it keeps happening, call us on{" "}
          <a href={`tel:${site.contact.phoneE164}`} className="font-semibold text-brand-text underline">
            {site.contact.phoneDisplay}
          </a>
          .
        </p>
        {error.digest && <p className="mt-2 font-mono text-[11px] text-ink-subtle">Reference: {error.digest}</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={reset} className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover">
            Try again
          </button>
          <Link href="/" className="rounded-xl border border-line-strong px-4 py-2.5 text-sm font-semibold text-ink hover:bg-surface-2">
            Home page
          </Link>
        </div>
      </div>
    </main>
  );
}
