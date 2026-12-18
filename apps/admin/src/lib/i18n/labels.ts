import type { OpenStatus } from "@shared/lib/hours";
import { fmtDateTime, type OrderRow } from "@/lib/admin/types";
import type { MessageKey, Translator } from "./translate";

/*
 * Screen labels for values stored in English (statuses, modes, order types). The
 * English maps in lib/admin/types.ts stay as they are: printed bills, CSV exports
 * and GST documents keep using them.
 */

export const statusLabel = (t: Translator, s: string) => t.dyn(`status.${s}`, s);
export const statusAction = (t: Translator, s: string) => t.dyn(`statusAction.${s}`, s);
export const paymentModeLabel = (t: Translator, m: string) => t.dyn(`payMode.${m}`, m);
export const paymentStatusLabel = (t: Translator, s: string) => t.dyn(`payStatus.${s}`, s);
export const bookingStatusLabel = (t: Translator, s: string) => t.dyn(`booking.${s}`, s);

/** Dine-in / Takeaway / Delivery, or a custom order's own category (data, kept as typed) */
export const orderTypeLabel = (t: Translator, o: Pick<OrderRow, "order_type" | "attributes">) =>
  o.order_type === "custom" ? (o.attributes?.custom?.category ?? t("orderType.custom")) : t.dyn(`orderType.${o.order_type}`, o.order_type);

export const customerLabel = (t: Translator, o: Pick<OrderRow, "customer_name">) => o.customer_name?.trim() || t("common.noName");

export function timeAgo(t: Translator, iso: string, now = Date.now()): string {
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (mins < 1) return t("time.justNow");
  if (mins < 60) return t("time.minAgo", { n: mins });
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return t("time.hoursAgo", { n: hrs });
  return fmtDateTime(iso);
}

const STATE_LABEL: Record<string, MessageKey> = {
  "Open now": "store.openNow",
  "Closing soon": "store.closingSoon",
  Closed: "store.closed",
};

/** The shared open/closed status (written in English for the public site) in the portal's language. */
export function storeStatusText(t: Translator, status: Pick<OpenStatus, "label" | "detail">): { label: string; detail: string } {
  const label = STATE_LABEL[status.label] ? t(STATE_LABEL[status.label]) : status.label;
  const d = status.detail ?? "";
  let detail = d;
  let m: RegExpMatchArray | null;
  if ((m = d.match(/^until (.+)$/))) detail = t("store.until", { time: m[1] });
  else if ((m = d.match(/^opens tomorrow (.+)$/))) detail = t("store.opensTomorrow", { time: m[1] });
  else if ((m = d.match(/^opens (Mon|Tue|Wed|Thu|Fri|Sat|Sun) (.+)$/))) detail = t("store.opensOn", { day: m[1], time: m[2] });
  else if ((m = d.match(/^opens (.+)$/))) detail = t("store.opens", { time: m[1] });
  else if ((m = d.match(/^reopens (.+)$/))) detail = t("store.reopens", { when: m[1] });
  else if (d === "temporarily") detail = t("store.temporarily");
  else if (d === "for now") detail = t("store.forNow");
  // Anything else is the manager's own note: shown as typed
  return { label, detail };
}

/*
 * Errors from the portal's API. The server keeps sending English (the API is
 * unchanged); known messages are shown in the portal's language, anything else
 * (a database message with its own details) as sent.
 */
const API_MESSAGES: Record<string, MessageKey> = {
  "Can't reach the server. Check your connection and try again.": "error.network",
  "Something went wrong. Please try again.": "error.generic",
  "You don't have permission to do that.": "error.forbidden",
  "That already exists.": "error.duplicateShort",
  "Something else still uses this, so it can't be changed.": "error.inUseChange",
  "Some of the values aren't allowed. Check the form and try again.": "error.invalidValues",
  "Invalid request.": "error.invalidRequest",
  "Please sign in again.": "error.signedOut",
  "The portal is locked. Enter your password to continue.": "error.locked",
  "Only the owner can do this.": "error.ownerOnly",
  "Only a manager or the owner can do this.": "error.managerOnly",
  "Only the owner can change how GST is charged.": "error.ownerGst",
  "Only the owner can change the GSTIN.": "error.ownerGstin",
  "Only the owner can change the UPI ID.": "error.ownerUpi",
  "You don't have permission to change this outlet's settings.": "error.outletSettings",
  "This account is not a staff member of this cafe.": "error.notMember",
  "Your account doesn't have access to this cafe's portal.": "error.noAccess",
  "Sign out and sign in again with your authenticator code first.": "error.aal2",
  "Too many attempts for this account. Please wait 10 minutes and try again.": "error.rateLimitedAccount",
  "Too many attempts. Please wait a few minutes and try again.": "error.rateLimited",
  "Too many requests. Please wait a minute and try again.": "error.tooManyRequests",
  "Wrong email or password.": "error.badCredentials",
  "That password isn't right.": "error.badPassword",
  "Your current password isn't right.": "error.badCurrentPassword",
  "Choose a password you haven't used here before.": "error.samePassword",
  "This account's email address isn't confirmed yet.": "error.emailNotConfirmed",
  "Please complete the security check.": "error.captcha",
  "Sign-in is paused: the security check isn't configured on the server.": "error.captchaUnconfigured",
  "Enter the code from your authenticator app.": "error.mfaRequired",
  "That code didn't work. Check the time on your phone and try the newest code.": "error.badCodeTime",
  "That code didn't work. Use the latest 6-digit code from your authenticator app.": "error.badCode",
  "Two-step verification isn't waiting for a code.": "error.noMfaPending",
  "Couldn't load your authenticator apps. Please try again.": "error.factors",
  "Couldn't start the set-up. Please try again.": "error.enroll",
  "That file isn't a photo we can use. Use a JPG, PNG or WebP photo.": "error.badImage",
  "That photo is too large. Try a smaller one.": "error.tooLarge",
  "The offer must end after it starts.": "error.badDates",
  "Two options have the same name.": "error.duplicateOption",
  "Booking not found.": "error.bookingNotFound",
  "Dish not found.": "error.dishNotFound",
  "Offer not found.": "error.offerNotFound",
  "Couldn't reach the account service. Please try again.": "error.edgeUnreachable",
  "Couldn't add them to the team. Please try again.": "error.staffAdd",
  "The admin portal isn't configured yet.": "error.notConfigured",
  "Cross-site request blocked.": "error.crossSite",
};

/** A message the portal's API sent, in the portal's language when it is one we know. */
export function apiMessage(t: Translator, message: string): string {
  const key = API_MESSAGES[message];
  if (key) return t(key);
  const ref = message.match(/^Something went wrong\. Please try again \(reference ([\w-]+)\)\.$/);
  if (ref) return t("error.genericRef", { ref: ref[1] });
  return message;
}

/** For tests: every message we translate */
export const KNOWN_API_MESSAGES = Object.keys(API_MESSAGES);

/** The date-range check's message (lib/admin/dateRange.ts, English) in the portal's language. */
export function rangeErrorText(t: Translator, message: string): string {
  if (message === "Choose both a start and an end date.") return t("range.chooseBoth");
  if (message === "The end date can't be before the start date.") return t("range.endBeforeStart");
  return message;
}

/** The Intl locale for dates on screen (Latin digits in every language) */
export const intlLocale = (t: Translator) => `${t.locale}-IN-u-nu-latn`;

/** "Fri, 19 Dec" in the chosen language, from a YYYY-MM-DD key */
export const fmtDayKey = (t: Translator, key: string) =>
  new Intl.DateTimeFormat(intlLocale(t), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${key}T12:00:00Z`));

/** "Monday" in the chosen language */
export const dayLabel = (t: Translator, d: string) => t.dyn(`day.${d}`, d);
