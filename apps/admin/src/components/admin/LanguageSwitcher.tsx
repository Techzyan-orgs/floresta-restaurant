"use client";

import { Languages } from "lucide-react";
import { cn } from "@shared/lib/format";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { LOCALES, LOCALE_NAME, HTML_LANG } from "@/lib/i18n/locales";

/**
 * English / বাংলা / हिन्दी for the portal on this device (a cookie; the public site
 * is not affected). Each language is written in its own script so anyone can find theirs.
 */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();
  return (
    <div className={cn("space-y-1", className)}>
      <p className="flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-ink-subtle" title={t("lang.hint")}>
        <Languages className="size-3.5" aria-hidden /> {t("lang.label")}
      </p>
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-surface-2 p-1 text-[11px] font-semibold" role="radiogroup" aria-label={t("lang.hint")}>
        {LOCALES.map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            lang={HTML_LANG[l]}
            aria-checked={locale === l}
            onClick={() => setLocale(l)}
            className={cn("truncate rounded-lg px-1.5 py-1 transition", locale === l ? "bg-surface text-ink shadow-card" : "text-ink-muted hover:text-ink")}
          >
            {LOCALE_NAME[l]}
          </button>
        ))}
      </div>
    </div>
  );
}
