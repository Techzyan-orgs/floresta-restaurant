"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { HTML_LANG, LOCALE_COOKIE, type Locale } from "./locales";
import { makeTranslator, setActiveLocale, type Translator } from "./translate";

interface I18nValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: Translator;
}

const I18nContext = createContext<I18nValue | null>(null);

/** One year; the cookie is only a preference (no session data). */
const MAX_AGE = 60 * 60 * 24 * 365;

function saveLocale(locale: Locale) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax${secure}`;
}

/**
 * The portal's language. `initialLocale` comes from the cookie on the server (root
 * layout), so the first render already matches what the browser shows.
 */
export function I18nProvider({ initialLocale, children }: { initialLocale: Locale; children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  // Code outside rendering (errorText, confirm prompts) reads the same language
  setActiveLocale(locale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    setActiveLocale(next);
    document.documentElement.lang = HTML_LANG[next];
    try {
      saveLocale(next);
    } catch {
      // cookies blocked: applies for this visit only
    }
  }, []);

  const value = useMemo<I18nValue>(() => ({ locale, setLocale, t: makeTranslator(locale) }), [locale, setLocale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** English when rendered outside the provider (a test, an error boundary above it). */
const FALLBACK: I18nValue = { locale: "en", setLocale: () => undefined, t: makeTranslator("en") };

export function useI18n(): I18nValue {
  return useContext(I18nContext) ?? FALLBACK;
}

/** `const t = useT(); t("orders.title")` */
export function useT(): Translator {
  return useI18n().t;
}
