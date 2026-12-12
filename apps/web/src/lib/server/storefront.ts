import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { site } from "@shared/config/site";
import { toStorefrontSettings, type BranchSettingsRow, type StorefrontSettings } from "@shared/lib/branchSettings";
import { closurePhase } from "@shared/lib/closure";
import { isDatabaseConfigured, withDb } from "@shared/lib/server/db";
import { opsAlert } from "@shared/lib/server/notify";
import { offerWindow, type OfferSchedule } from "@shared/lib/offerSchedule";

/** Cache tags invalidated by the admin portal (src/lib/cacheTags.ts, shared with it). */
import { OFFERS_TAG, STOREFRONT_TAG } from "@shared/lib/cacheTags";
export { OFFERS_TAG, STOREFRONT_TAG };

export type { ClosureNotice } from "@shared/lib/closure";
export type { StorefrontSettings } from "@shared/lib/branchSettings";


/**
 * The database is configured but couldn't be read. Outside a build this is
 * cached briefly (30 s, gone after 5 min) instead of like real data, and
 * alerted. During `next build` it fails the build, so a database outage is
 * never baked into the deployed page.
 */
export async function databaseReadFailed(what: string, err: unknown): Promise<void> {
  const message = err instanceof Error ? err.message : String(err);
  if (process.env.NEXT_PHASE === "phase-production-build") {
    throw new Error(`[${what}] database read failed during build: ${message}`);
  }
  cacheLife({ stale: 30, revalidate: 30, expire: 300 });
  await opsAlert(`${what}_read_failed`, { error: message });
}

function fallback(): StorefrontSettings {
  return {
    hours: site.hours,
    manualStatus: "auto",
    manualNote: null,
    closure: { isActive: false },
    closurePhaseAtRender: "none",
    acceptsDelivery: true,
    acceptsTakeaway: true,
    acceptsDineIn: true,
    minOrder: 0,
    upiVpa: site.ordering.upiVpa,
    onlineOrdering: false,
    bookingsOnline: false,
    optinOnline: false,
    webGst: false,
    webGstInclusive: false,
  };
}

/** Outlet settings for the storefront (default branch). */
export async function getStorefrontSettings(): Promise<StorefrontSettings> {
  "use cache";
  cacheTag(STOREFRONT_TAG);


  if (!isDatabaseConfigured()) {
    cacheLife("minutes");
    return fallback();
  }
  try {
    const [[row], [features]] = (await withDb((sql) => Promise.all([
      sql<BranchSettingsRow[]>`
        select bs.timings, bs.manual_status, bs.manual_status_note, bs.closure_notice, bs.accepts_delivery,
               bs.accepts_takeaway, bs.accepts_dine_in, bs.min_order_amount, bs.upi_vpa
        from public.branch_settings bs
        join public.branches b on b.cafe_id = bs.cafe_id and b.id = bs.branch_id and b.is_default
        where bs.cafe_id = (select private.backend_cafe_id())`,
      sql<{ bookings: boolean; optin: boolean; checkout: boolean }[]>`
        select to_regprocedure('api.create_reservation_v1(jsonb)') is not null as bookings,
               to_regprocedure('api.whatsapp_opt_in_v1(jsonb)') is not null as optin,
               to_regprocedure('api.web_checkout_v1()') is not null as checkout`,
    ])))!;
    // Only called once migration 0016 exists (calling a missing function fails the whole query)
    const checkout = features?.checkout
      ? (await withDb((sql) => sql<{ cfg: { gst?: boolean; inclusive?: boolean } }[]>`select api.web_checkout_v1() as cfg`))?.[0]?.cfg
      : undefined;
    if (!row) throw new Error("No branch_settings row for the default branch");
    cacheLife("minutes");
    const settings = toStorefrontSettings(row, true);
    return {
      ...settings,
      closurePhaseAtRender: closurePhase(settings.closure, new Date(), site.timezone),
      bookingsOnline: !!features?.bookings,
      optinOnline: !!features?.optin,
      webGst: !!checkout?.gst,
      webGstInclusive: !!checkout?.gst && !!checkout?.inclusive,
    };
  } catch (err) {
    await databaseReadFailed("storefront", err);
    return fallback();
  }
}

export interface ActiveOffer {
  id: string;
  tagline: string;
  discountLabel: string;
  title: string;
  description: string;
  minOrder?: number;
  couponCode?: string;
  /** For the order tray's estimate of the coupon (the database applies the real discount) */
  discountType: "percentage" | "flat" | "none";
  discountValue: number;
  maxDiscount?: number;
  /** When the offer (and its coupon) starts to apply. It is shown on the site before this, as "coming soon". */
  startsAt: string;
  endsAt: string;
  /** The offer hadn't started when this data was cached (server render before the browser clock takes over) */
  upcomingAtRender: boolean;
  /** Repeating days/times (migration 0018); all null for a one-off offer */
  schedule: OfferSchedule;
  /** The offer applied when this data was cached */
  openAtRender: boolean;
  ctaText: string;
  ctaHref: string;
  /** No code: the database applies it to website orders by itself (contract 1.17.0, migration 0022) */
  autoApply: boolean;
}

/** "1.17.0" ≥ "1.16.2" … */
function versionAtLeast(version: unknown, min: string): boolean {
  const a = String(version ?? "").split(".").map(Number);
  const b = min.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const x = a[i] || 0, y = b[i] || 0;
    if (x !== y) return x > y;
  }
  return true;
}

/** The current special offer (Spicy Garden's SpecialOfferBanner), or null. */
export async function getActiveOffer(): Promise<ActiveOffer | null> {
  "use cache";
  cacheTag(OFFERS_TAG);


  if (!isDatabaseConfigured()) {
    cacheLife("minutes");
    return null;
  }
  try {
    const [[o], [contract]] = (await withDb((sql) => Promise.all([sql<
      {
        id: string;
        title: string;
        tagline: string | null;
        description: string;
        discount_type: "percentage" | "flat" | "none";
        discount_value: string;
        max_discount: string | null;
        coupon_code: string | null;
        min_order_amount: string;
        starts_at: Date;
        ends_at: Date;
        repeat_days: number[] | null;
        daily_from: string | null;
        daily_to: string | null;
        cta_text: string;
        cta_href: string;
      }[]
    >`
      select id, title, tagline, description, discount_type, discount_value, max_discount, coupon_code, min_order_amount,
             starts_at, ends_at, cta_text, cta_href,
             -- Read through to_jsonb so this also works before migration 0018 adds the columns
             to_jsonb(so) -> 'repeat_days' as repeat_days, to_jsonb(so) ->> 'daily_from' as daily_from, to_jsonb(so) ->> 'daily_to' as daily_to
      from public.special_offers so
      where cafe_id = (select private.backend_cafe_id()) and is_active and now() < ends_at
      -- Shown from the moment it is announced; a running offer comes before an upcoming one
      order by (starts_at <= now()) desc, starts_at asc, ends_at asc
      limit 1`,
      sql<{ info: { version?: string } }[]>`select api.contract_info() as info`])))!;
    cacheLife("minutes");
    if (!o) return null;
    const schedule: OfferSchedule = {
      repeatDays: Array.isArray(o.repeat_days) && o.repeat_days.length ? o.repeat_days.map(Number) : null,
      dailyFrom: o.daily_from,
      dailyTo: o.daily_to,
    };
    const value = Number(o.discount_value);
    return {
      id: o.id,
      title: o.title,
      tagline: o.tagline ?? "Limited-time special",
      description: o.description,
      discountLabel:
        o.discount_type === "percentage" ? `${value}% OFF` : o.discount_type === "flat" ? `₹${value} OFF` : "Special deal",
      minOrder: Number(o.min_order_amount) || undefined,
      couponCode: o.coupon_code ?? undefined,
      discountType: o.discount_type,
      discountValue: value,
      maxDiscount: o.max_discount == null ? undefined : Number(o.max_discount),
      startsAt: new Date(o.starts_at).toISOString(),
      endsAt: new Date(o.ends_at).toISOString(),
      upcomingAtRender: new Date(o.starts_at).getTime() > Date.now(),
      schedule,
      openAtRender: !!offerWindow(schedule, new Date(o.starts_at).getTime(), new Date(o.ends_at).getTime(), Date.now())?.open,
      ctaText: o.cta_text,
      // Only in-page anchors or same-site paths (never javascript: or external)
      ctaHref: /^(#[a-z0-9-]+|\/[a-z0-9/#?=&-]*)$/i.test(o.cta_href) ? o.cta_href : "#menu",
      // Before migration 0022 a no-code offer gives no discount, so the site mustn't show one
      autoApply: !o.coupon_code && o.discount_type !== "none" && versionAtLeast(contract?.info?.version, "1.17.0"),
    };
  } catch (err) {
    await databaseReadFailed("offers", err);
    return null;
  }
}
