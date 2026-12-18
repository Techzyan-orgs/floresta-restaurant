import { bn } from "./bn";
import { en, type MessageKey } from "./en";
import { hi } from "./hi";
import type { Locale } from "./locales";

export type { MessageKey };

/** Every bn / hi dictionary has exactly en's keys (typed here, tested in tests/i18n.test.ts). */
export const DICTIONARIES: Record<Locale, Record<MessageKey, string>> = { en, bn, hi };

export type Vars = Record<string, string | number>;

/** "{name}" placeholders; a placeholder without a value is left as it is. */
function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** The text for `key` in `locale`; English when the locale has no (or an empty) text for it. */
export function translate(locale: Locale, key: MessageKey, vars?: Vars): string {
  const text = DICTIONARIES[locale]?.[key] || en[key] || key;
  return fill(text, vars);
}

export const isMessageKey = (key: string): key is MessageKey => Object.prototype.hasOwnProperty.call(en, key);

/** Keys with a plural pair: "x_one" / "x_other" */
export type PluralKey = { [K in MessageKey]: K extends `${infer B}_one` ? (`${B}_other` extends MessageKey ? B : never) : never }[MessageKey];

/**
 * Plural text with `{n}` filled in. English (and the plural rules of bn / hi) pick
 * "one" or "other"; staff Bengali and Hindi rarely change the noun, so both keys may match.
 */
export function translatePlural(locale: Locale, key: PluralKey, n: number, vars?: Vars): string {
  const form = new Intl.PluralRules(locale === "en" ? "en-IN" : locale).select(n) === "one" ? "one" : "other";
  return translate(locale, `${key}_${form}` as MessageKey, { n, ...vars });
}

/** The translator handed to components by useT() (and to plain functions that need one). */
export interface Translator {
  (key: MessageKey, vars?: Vars): string;
  /** Plural text: t.n("orders.count", 3) */
  n: (key: PluralKey, n: number, vars?: Vars) => string;
  /** A key built at run time (a status, a mode…): the key's text, else `fallback` */
  dyn: (key: string, fallback: string, vars?: Vars) => string;
  locale: Locale;
}

export function makeTranslator(locale: Locale): Translator {
  const t = ((key: MessageKey, vars?: Vars) => translate(locale, key, vars)) as Translator;
  t.n = (key, n, vars) => translatePlural(locale, key, n, vars);
  t.dyn = (key, fallback, vars) => (isMessageKey(key) ? translate(locale, key, vars) : fill(fallback, vars));
  t.locale = locale;
  return t;
}

/*
 * The language in use, for code that runs outside React rendering (errorText() in a
 * catch block, a confirm() prompt). The provider keeps it in step with the switcher.
 */
let active: Locale = "en";
let activeT = makeTranslator(active);

export function setActiveLocale(locale: Locale) {
  if (locale === active) return;
  active = locale;
  activeT = makeTranslator(locale);
}

export const activeTranslator = (): Translator => activeT;
