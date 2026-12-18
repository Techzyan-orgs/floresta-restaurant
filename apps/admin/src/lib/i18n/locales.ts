/**
 * The admin portal's languages (the public website is English only and never reads
 * this). The choice is kept per device in a cookie, so the server renders the page
 * in the right language from the first byte (no flash, no hydration mismatch).
 */
export const LOCALES = ["en", "bn", "hi"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

/** Readable by the browser on purpose (not a secret): the switcher writes it, the root layout reads it. */
export const LOCALE_COOKIE = "floresta_admin_lang";

/** Each language in its own script, so staff can find theirs whatever is showing. */
export const LOCALE_NAME: Record<Locale, string> = {
  en: "English",
  bn: "বাংলা",
  hi: "हिन्दी",
};

/** <html lang>: screen readers and the browser's font choice follow it. */
export const HTML_LANG: Record<Locale, string> = {
  en: "en-IN",
  bn: "bn-IN",
  hi: "hi-IN",
};

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);

export const parseLocale = (v: unknown): Locale => (isLocale(v) ? v : DEFAULT_LOCALE);
