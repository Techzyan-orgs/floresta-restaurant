"use client";

import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { reportClientError } from "@shared/lib/reportError";
import { useT } from "@/lib/i18n/I18nProvider";

/** Error screen for any portal page. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  useEffect(() => {
    reportClientError(error, "admin-error-boundary");
  }, [error]);

  return (
    <main id="main" className="flex min-h-dvh items-center justify-center bg-canvas p-6">
      <div role="alert" className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 text-center shadow-card">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-danger-soft text-danger-ink">
          <AlertTriangle className="size-7" aria-hidden />
        </div>
        <h1 className="mt-4 font-display text-2xl font-bold text-ink">{t("errorPage.title")}</h1>
        <p className="mt-2 text-sm text-ink-muted">{t("errorPage.body")}</p>
        {error.digest && <p className="mt-2 font-mono text-[11px] text-ink-subtle">{t("errorPage.reference", { ref: error.digest })}</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={reset} className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover">
            {t("common.retry")}
          </button>
          <Link href="/admin" className="rounded-xl border border-line-strong px-4 py-2.5 text-sm font-semibold text-ink hover:bg-surface-2">
            {t("errorPage.home")}
          </Link>
        </div>
      </div>
    </main>
  );
}
