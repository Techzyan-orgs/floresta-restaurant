import type { DayKey, OpeningHours } from "@shared/config/site";
import type { ClosureNotice, ClosurePhase } from "@shared/lib/closure";

/** Opening status, services and checkout options of the default outlet, as the storefront and the portal use them. */
export interface StorefrontSettings {
  hours: Record<DayKey, OpeningHours>;
  manualStatus: "auto" | "open" | "closed";
  manualNote: string | null;
  closure: ClosureNotice;
  /** The closure phase when this data was cached, so the banner renders on the server (no layout shift) */
  closurePhaseAtRender: ClosurePhase;
  acceptsDelivery: boolean;
  acceptsTakeaway: boolean;
  acceptsDineIn: boolean;
  minOrder: number;
  upiVpa: string | null;
  /** True when orders go to the shared database; false = WhatsApp fallback */
  onlineOrdering: boolean;
  /** Bookings are saved to the admin portal (migration 0010); otherwise sent on WhatsApp */
  bookingsOnline: boolean;
  /** WhatsApp offer opt-ins can be stored (migration 0006) */
  optinOnline: boolean;
  /** The owner adds GST (CGST 2.5% + SGST 2.5%) to website orders (migration 0016) */
  webGst: boolean;
  /** Menu prices already include that GST: it is shown inside the total, not added (migration 0023) */
  webGstInclusive: boolean;
}


/** public.branch_settings columns used by the storefront and the admin portal. */
export interface BranchSettingsRow {
  timings: Partial<Record<DayKey, { open?: string | null; close?: string | null } | null>> | null;
  manual_status: "auto" | "open" | "closed";
  manual_status_note: string | null;
  closure_notice: { is_active?: boolean; title?: string; message?: string; reopen_text?: string; starts_on?: string; ends_on?: string } | null;
  accepts_delivery: boolean;
  accepts_takeaway: boolean;
  accepts_dine_in: boolean;
  min_order_amount: string | number;
  upi_vpa: string | null;
}

export const BRANCH_SETTINGS_COLUMNS =
  "timings, manual_status, manual_status_note, closure_notice, accepts_delivery, accepts_takeaway, accepts_dine_in, min_order_amount, upi_vpa";

const DAYS: DayKey[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** Same mapping on the server (storefront) and in the browser (admin live-status card). */
export function toStorefrontSettings(row: BranchSettingsRow, onlineOrdering: boolean): StorefrontSettings {
  const hours = Object.fromEntries(
    DAYS.map((d) => {
      const t = row.timings?.[d];
      return [d, t?.open && t?.close ? { open: t.open, close: t.close } : { open: null, close: null }];
    })
  ) as Record<DayKey, OpeningHours>;

  return {
    hours,
    manualStatus: row.manual_status,
    manualNote: row.manual_status_note,
    closure: {
      isActive: !!row.closure_notice?.is_active,
      title: row.closure_notice?.title,
      message: row.closure_notice?.message,
      reopenText: row.closure_notice?.reopen_text,
      startsOn: row.closure_notice?.starts_on,
      endsOn: row.closure_notice?.ends_on,
    },
    acceptsDelivery: row.accepts_delivery,
    acceptsTakeaway: row.accepts_takeaway,
    acceptsDineIn: row.accepts_dine_in,
    minOrder: Number(row.min_order_amount),
    upiVpa: row.upi_vpa,
    onlineOrdering,
    // Filled in by the storefront loader (lib/server/storefront.ts); defaults for the admin portal
    closurePhaseAtRender: "none",
    bookingsOnline: onlineOrdering,
    optinOnline: onlineOrdering,
    webGst: false,
    webGstInclusive: false,
  };
}
