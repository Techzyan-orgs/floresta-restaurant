import * as common from "./common";
import * as security from "./security";
import * as staff from "./staff";
import * as contacts from "./contacts";
import * as categories from "./categories";
import * as menu from "./menu";
import * as offers from "./offers";
import * as analytics from "./analytics";
import * as paymentsPage from "./paymentsPage";
import * as timing from "./timing";
import * as bookings from "./bookings";
import * as gstDocs from "./gstDocs";
import * as dayClose from "./dayClose";
import * as payments from "./payments";
import * as customOrder from "./customOrder";
import * as newOrder from "./newOrder";
import * as dates from "./dates";
import * as orders from "./orders";
import * as overview from "./overview";
import * as login from "./login";
import * as shell from "./shell";
import * as themes from "./themes";

/**
 * Every section of the dictionary. Each module exports `en` and its `bn` / `hi`
 * (typed Dict<typeof en>, so a missing or extra key fails the typecheck); the
 * tests also check that no key is in two sections.
 */
export const SECTIONS = { common, shell, themes, login, overview, orders, dates, newOrder, customOrder, payments, dayClose, gstDocs, bookings, timing, paymentsPage, analytics, offers, menu, categories, contacts, staff, security } as const;

export type Sections = typeof SECTIONS;

export function merge(locale: "en" | "bn" | "hi"): Record<string, string> {
  return Object.assign({}, ...Object.values(SECTIONS).map((s) => s[locale]));
}
