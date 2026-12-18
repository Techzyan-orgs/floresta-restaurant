import { createElement, type ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DAY_ORDER } from "@shared/lib/hours";
import { LanguageSwitcher } from "@/components/admin/LanguageSwitcher";
import { BILL_TYPES, CHARGE_TYPES } from "@/lib/admin/billing";
import { RANGE_LABEL } from "@/lib/admin/dateRange";
import { ADMIN_THEMES } from "@/lib/admin/themes";
import { ORDER_TYPE_LABEL, PAYMENT_MODE_LABEL, STATUS_ACTION, STATUS_LABEL } from "@/lib/admin/types";
import { I18nProvider } from "@/lib/i18n/I18nProvider";
import { KNOWN_API_MESSAGES, apiMessage, rangeErrorText, storeStatusText } from "@/lib/i18n/labels";
import { LOCALES, LOCALE_NAME, parseLocale } from "@/lib/i18n/locales";
import { SECTIONS } from "@/lib/i18n/messages";
import { DICTIONARIES, isMessageKey, makeTranslator, translate } from "@/lib/i18n/translate";

const en = DICTIONARIES.en;
const keys = Object.keys(en).sort();
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("dictionaries", () => {
  it.each(["bn", "hi"] as const)("%s has exactly the English keys", (locale) => {
    expect(Object.keys(DICTIONARIES[locale]).sort()).toEqual(keys);
  });

  it("each section has the same keys in en, bn and hi", () => {
    for (const [name, s] of Object.entries(SECTIONS)) {
      const enKeys = Object.keys(s.en).sort();
      expect(Object.keys(s.bn).sort(), `${name}.bn`).toEqual(enKeys);
      expect(Object.keys(s.hi).sort(), `${name}.hi`).toEqual(enKeys);
    }
  });

  it("no key is defined in two sections", () => {
    const seen = new Map<string, string>();
    const clashes: string[] = [];
    for (const [name, s] of Object.entries(SECTIONS)) {
      for (const k of Object.keys(s.en)) {
        if (seen.has(k)) clashes.push(`${k} (${seen.get(k)} and ${name})`);
        seen.set(k, name);
      }
    }
    expect(clashes).toEqual([]);
  });

  it("has no empty texts", () => {
    for (const locale of LOCALES) {
      const empty = Object.entries(DICTIONARIES[locale]).filter(([, v]) => !v.trim()).map(([k]) => k);
      expect(empty, locale).toEqual([]);
    }
  });

  it("uses the same {placeholders} in every language", () => {
    for (const locale of ["bn", "hi"] as const) {
      const wrong = keys.filter((k) => placeholders(DICTIONARIES[locale][k as keyof typeof en]).join() !== placeholders(en[k as keyof typeof en]).join());
      expect(wrong, locale).toEqual([]);
    }
  });

  it("pairs every _one with an _other", () => {
    const lonely = keys.filter((k) => k.endsWith("_one") && !isMessageKey(k.replace(/_one$/, "_other")));
    expect(lonely).toEqual([]);
  });

  it("writes numbers in Latin digits", () => {
    for (const locale of ["bn", "hi"] as const) {
      const native = Object.entries(DICTIONARIES[locale]).filter(([, v]) => /[০-৯०-९]/.test(v)).map(([k]) => k);
      expect(native, locale).toEqual([]);
    }
  });
});

describe("keys built at run time", () => {
  const missing = (prefix: string, values: Iterable<string>) => [...values].filter((v) => !isMessageKey(`${prefix}.${v}`));

  it("cover every stored value the screens translate", () => {
    expect(missing("status", Object.keys(STATUS_LABEL))).toEqual([]);
    expect(missing("statusAction", Object.keys(STATUS_ACTION))).toEqual([]);
    expect(missing("orderType", Object.keys(ORDER_TYPE_LABEL))).toEqual([]);
    expect(missing("payMode", Object.keys(PAYMENT_MODE_LABEL))).toEqual([]);
    expect(missing("payStatus", ["unpaid", "paid", "refunded", "partial"])).toEqual([]);
    expect(missing("booking", ["requested", "confirmed", "declined", "cancelled", "arrived", "no_show"])).toEqual([]);
    expect(missing("charge", CHARGE_TYPES.map((c) => c.value))).toEqual([]);
    expect(missing("billType", Object.keys(BILL_TYPES))).toEqual([]);
    expect(missing("day", DAY_ORDER)).toEqual([]);
    expect(missing("range", Object.keys(RANGE_LABEL))).toEqual([]);
    expect(missing("theme", ADMIN_THEMES.map((th) => th.id))).toEqual([]);
    expect(missing("role", ["owner", "manager", "staff"])).toEqual([]);
  });
});

describe("translator", () => {
  const bn = makeTranslator("bn");
  const enT = makeTranslator("en");

  it("fills placeholders and falls back to English", () => {
    expect(translate("en", "mn.saved", { name: "Dal" })).toBe("“Dal” saved.");
    expect(bn("mn.saved", { name: "Dal" })).toContain("Dal");
    expect(bn.dyn("status.nope", "Fallback {x}", { x: 1 })).toBe("Fallback 1");
  });

  it("picks plural forms", () => {
    expect(enT.n("ca.dishes", 1)).toBe("1 dish");
    expect(enT.n("ca.dishes", 3)).toBe("3 dishes");
  });

  it("reads only known languages from the cookie", () => {
    expect(parseLocale("bn")).toBe("bn");
    expect(parseLocale("fr")).toBe("en");
    expect(parseLocale(undefined)).toBe("en");
  });
});

describe("API messages", () => {
  it("keeps every known server message word for word in English", () => {
    const enT = makeTranslator("en");
    expect(KNOWN_API_MESSAGES.filter((m) => apiMessage(enT, m) !== m)).toEqual([]);
  });

  it("translates known messages and passes unknown ones through", () => {
    const hi = makeTranslator("hi");
    expect(apiMessage(hi, "Wrong email or password.")).not.toBe("Wrong email or password.");
    expect(apiMessage(hi, "duplicate key value violates unique constraint")).toBe("duplicate key value violates unique constraint");
    expect(apiMessage(hi, "Something went wrong. Please try again (reference ab-12).")).toContain("ab-12");
    expect(rangeErrorText(hi, "Choose both a start and an end date.")).not.toMatch(/Choose/);
  });
});

describe("store status", () => {
  const bn = makeTranslator("bn");
  it("translates the shared English status and keeps notes as typed", () => {
    const en = makeTranslator("en");
    expect(storeStatusText(en, { label: "Open now", detail: "until 10:30 pm" })).toEqual({ label: "Open now", detail: "until 10:30 pm" });
    const s = storeStatusText(bn, { label: "Closed", detail: "opens tomorrow 12:00 pm" });
    expect(s.label).not.toBe("Closed");
    expect(s.detail).toContain("12:00 pm");
    expect(storeStatusText(bn, { label: "Closed", detail: "Durga Puja" }).detail).toBe("Durga Puja");
  });
});

describe("language switcher", () => {
  it("renders every language in its own script, with the current one checked", () => {
    const html = renderToString(createElement(I18nProvider, { initialLocale: "hi" } as ComponentProps<typeof I18nProvider>, createElement(LanguageSwitcher)));
    for (const l of LOCALES) expect(html).toContain(LOCALE_NAME[l]);
    const checked = [...html.matchAll(/lang="([\w-]+)" aria-checked="true"/g)].map((m) => m[1]);
    expect(checked).toEqual(["hi-IN"]);
    expect(html).toContain(translate("hi", "lang.label"));
  });
});
