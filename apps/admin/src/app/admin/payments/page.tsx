"use client";

import { BadgeCheck, CalendarCheck2, FileText, Receipt, Save, Wallet } from "lucide-react";
import { DailyCloseModal } from "@/components/admin/DailyCloseModal";
import { Gstr1Modal } from "@/components/admin/GstDocsModals";
import { useEffect, useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { Card, CardTitle, Field, Notice, PageHeader, Spinner, Toggle, errorText, inputClass } from "@/components/admin/ui";
import { cn } from "@shared/lib/format";
import { apiGet, apiPost } from "@/lib/api";
import { gstState, isGstin } from "@/lib/admin/billing";
import { REFRESH_FAILED, revalidateStorefront } from "@/lib/storefront";

const VPA = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

/** UPI ID and GST on website orders (both owner-only to change). */
export default function PaymentsSettingsPage() {
  const { branchSettings, reloadBranchSettings, isOwner, isManager, billing } = useAdmin();
  const [gstr1Open, setGstr1Open] = useState(false);
  const [dayCloseOpen, setDayCloseOpen] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  // UPI ID
  const [upi, setUpi] = useState(branchSettings.upi_vpa ?? "");
  const [upiSaving, setUpiSaving] = useState(false);
  async function saveUpi() {
    setMessage(null);
    const v = upi.trim();
    if (v && !VPA.test(v)) return setMessage({ tone: "error", text: "The UPI ID looks wrong (example: floresta@okaxis)." });
    setUpiSaving(true);
    try {
      await apiPost("settings/upi", { upi_vpa: v || null });
    } catch (err) {
      setUpiSaving(false);
      return setMessage({ tone: "error", text: errorText(err) });
    }
    setUpiSaving(false);
    const [, refreshed] = await Promise.all([reloadBranchSettings(), revalidateStorefront(["storefront"])]);
    setMessage(refreshed ? { tone: "success", text: v ? "UPI ID saved. The website uses it right away." : "UPI ID removed. Payment is collected on delivery." } : { tone: "error", text: REFRESH_FAILED });
  }

  // GST on website orders (cafe-wide; null = migration 0016 not run yet)
  const [webGst, setWebGst] = useState<boolean | null | undefined>(undefined);
  const [gstSaving, setGstSaving] = useState(false);
  useEffect(() => {
    let live = true;
    apiGet<{ webGst: boolean | null }>("settings/web-gst")
      .then((r) => live && setWebGst(r.webGst))
      .catch(() => live && setWebGst(null));
    return () => {
      live = false;
    };
  }, []);

  async function toggleWebGst(on: boolean) {
    setMessage(null);
    setGstSaving(true);
    try {
      await apiPost("settings/web-gst", { enabled: on });
      setWebGst(on);
      const refreshed = await revalidateStorefront(["storefront"]);
      setMessage(
        refreshed
          ? {
              tone: "success",
              text: billing.gstInclusive
                ? on ? "Website bills now show the GST included in the prices." : "Website bills no longer show GST."
                : on ? "GST is now added to website orders." : "Website orders no longer add GST.",
            }
          : { tone: "error", text: REFRESH_FAILED }
      );
    } catch (e) {
      setMessage({ tone: "error", text: errorText(e) });
    } finally {
      setGstSaving(false);
    }
  }

  // Prices include GST, or GST is added on top (cafe-wide, owner only)
  const [modeSaving, setModeSaving] = useState(false);
  async function setGstMode(inclusive: boolean) {
    if (inclusive === billing.gstInclusive) return;
    const ok = window.confirm(
      inclusive
        ? "Menu prices will be treated as already including GST. New bills work the CGST and SGST out of the price; nothing is added. Existing bills don't change. Continue?"
        : "GST will be added on top of menu prices on new bills. Existing bills don't change. Continue?"
    );
    if (!ok) return;
    setMessage(null);
    setModeSaving(true);
    try {
      await apiPost("settings/gst-mode", { inclusive });
      await revalidateStorefront(["storefront"]);
      // Every screen (counter orders, custom orders, bills) reads this when the portal loads
      window.location.reload();
    } catch (e) {
      setMessage({ tone: "error", text: errorText(e) });
      setModeSaving(false);
    }
  }

  const upiChanged = upi.trim() !== (branchSettings.upi_vpa ?? "");

  // The outlet's GSTIN (owner only). From database 1.26.0, GST is charged only while it is set.
  const savedGstin = billing.outletGstin ?? "";
  const [gstin, setGstin] = useState(savedGstin);
  const [gstinSaving, setGstinSaving] = useState(false);
  const gstinValue = gstin.replace(/\s/g, "").toUpperCase();
  async function saveGstin() {
    setMessage(null);
    if (gstinValue && !isGstin(gstinValue)) return setMessage({ tone: "error", text: "That GSTIN doesn't look right. It has 15 characters, like 19ABCDE1234F1Z5." });
    if (!gstinValue && billing.gstinRequired && !window.confirm("Without a GSTIN, no GST is charged on new orders and bills. Remove it?")) return;
    setGstinSaving(true);
    try {
      await apiPost("settings/gstin", { gstin: gstinValue || null });
      await revalidateStorefront(["storefront"]);
      // Every screen (counter orders, custom orders, bills) reads it when the portal loads
      window.location.reload();
    } catch (e) {
      setMessage({ tone: "error", text: errorText(e) });
      setGstinSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Payments & GST"
        description="The UPI ID customers pay to, GST on orders, and the monthly GST summary."
        actions={
          isManager ? (
            <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setDayCloseOpen(true)}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink-muted hover:text-ink"
            >
              <CalendarCheck2 className="size-4" aria-hidden /> Day close
            </button>
            {billing.gstDocs && (
            <button
              type="button"
              onClick={() => setGstr1Open(true)}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink-muted hover:text-ink"
            >
              <FileText className="size-4" aria-hidden /> GST summary
            </button>
            )}
            </div>
          ) : undefined
        }
      />
      <Gstr1Modal open={gstr1Open} onClose={() => setGstr1Open(false)} />
      <DailyCloseModal open={dayCloseOpen} onClose={() => setDayCloseOpen(false)} />

      <div className="space-y-4">
        {!isOwner && <Notice tone="info">Only the owner can change these settings.</Notice>}
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
        {billing.gstinUnknown && (
          <Notice tone="error">The saved GSTIN couldn&apos;t be loaded just now. Reload the page to see it; until then it can&apos;t be changed here.</Notice>
        )}
        {billing.gstinRequired && !billing.outletGstin && !billing.gstinUnknown && (
          <Notice tone="error">No GSTIN is saved for this outlet, so no GST is charged on new orders or bills. {isOwner ? "Add it below." : "Ask the owner to add it."}</Notice>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardTitle icon={<BadgeCheck className="size-4 text-brand-text" aria-hidden />}>GST registration</CardTitle>
            <Field
              label="Outlet GSTIN"
              htmlFor="gstin"
              hint="Printed on tax invoices. GST is charged on orders and bills only while a valid GSTIN is saved here."
            >
              <input
                id="gstin"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                disabled={!isOwner || gstinSaving || !!billing.gstinUnknown}
                maxLength={20}
                placeholder="19ABCDE1234F1Z5"
                autoComplete="off"
                className={cn(inputClass, "font-mono")}
              />
            </Field>
            {isGstin(gstinValue) && <p className="mt-2 text-xs text-ink-subtle">State: {gstState(gstinValue) ?? "unknown state code"}</p>}
            {isOwner && (
              <button
                type="button"
                onClick={() => void saveGstin()}
                disabled={gstinSaving || !!billing.gstinUnknown || gstinValue === savedGstin}
                className="mt-3 flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover disabled:opacity-60"
              >
                {gstinSaving ? <Spinner /> : <Save className="size-4" aria-hidden />} Save GSTIN
              </button>
            )}
          </Card>

          <Card>
            <CardTitle icon={<Wallet className="size-4 text-brand-text" aria-hidden />}>UPI payments</CardTitle>
            <Field label="UPI ID (VPA)" htmlFor="upi" hint="Customers who pick UPI get a “Pay with UPI” button for the exact amount after ordering. Leave empty to collect payment on delivery.">
              <input id="upi" value={upi} onChange={(e) => setUpi(e.target.value)} disabled={!isOwner || upiSaving} placeholder="floresta@okaxis" autoComplete="off" className={cn(inputClass, "font-mono")} />
            </Field>
            <p className="mt-3 text-xs text-ink-subtle">Mark UPI orders as paid in Orders after you see the money arrive. The website never confirms payments by itself.</p>
            {isOwner && (
              <button
                type="button"
                onClick={() => void saveUpi()}
                disabled={upiSaving || !upiChanged}
                className="mt-3 flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover disabled:opacity-60"
              >
                {upiSaving ? <Spinner /> : <Save className="size-4" aria-hidden />} Save UPI ID
              </button>
            )}
          </Card>

          <Card>
            <CardTitle
              icon={<Receipt className="size-4 text-brand-text" aria-hidden />}
              action={
                webGst !== null && webGst !== undefined ? (
                  <Toggle checked={webGst} onChange={(v) => void toggleWebGst(v)} label={billing.gstInclusive ? "Show GST on website bills" : "Add GST to website orders"} disabled={!isOwner || gstSaving} />
                ) : undefined
              }
            >
              GST on website orders
            </CardTitle>
            <div className="mb-3">
              <p className="mb-1.5 text-xs font-semibold text-ink-muted">Menu prices</p>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="How GST is charged">
                {(
                  [
                    [true, "Include GST", "The price is the final amount; GST is worked out of it."],
                    [false, "GST added on top", "CGST 2.5% + SGST 2.5% is added to the price."],
                  ] as const
                ).map(([value, label, hint]) => (
                  <button
                    key={label}
                    type="button"
                    role="radio"
                    aria-checked={billing.gstInclusive === value}
                    disabled={!isOwner || modeSaving}
                    onClick={() => void setGstMode(value)}
                    className={cn(
                      "rounded-xl border px-3 py-2.5 text-left transition disabled:cursor-not-allowed",
                      billing.gstInclusive === value ? "border-brand bg-brand-soft text-brand-soft-ink" : "border-line text-ink-muted hover:bg-surface-2",
                      !isOwner && billing.gstInclusive !== value && "opacity-60"
                    )}
                  >
                    <span className="flex items-center gap-2 text-sm font-bold">
                      {modeSaving && billing.gstInclusive !== value && <Spinner />}
                      {label}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug">{hint}</span>
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-ink-subtle">Applies to website, counter and custom orders from now on. Bills already made keep their tax.</p>
            </div>
            {webGst === undefined ? (
              <Spinner />
            ) : webGst === null ? (
              <p className="text-sm text-ink-muted">Run migration 20261208000016_web_orders_gst.sql in Supabase to switch this on.</p>
            ) : (
              <p className="text-sm text-ink-muted">
                {billing.gstInclusive ? (
                  <>
                    {webGst ? "On" : "Off"}: menu prices <strong>include</strong> GST, so nothing is ever added to the price. When on, website bills show the CGST 2.5% +
                    SGST 2.5% contained in the total.
                  </>
                ) : (
                  <>
                    {webGst ? "On" : "Off"}: website orders {webGst ? "add" : "don't add"} CGST 2.5% + SGST 2.5% on the bill after any coupon. Customers see it in the order
                    tray before ordering. Counter orders keep their own “Add GST” choice.
                  </>
                )}{" "}
                {billing.invoiceOnDemand ? "Tax-invoice numbers are issued when staff press “Generate bill” on an order." : "Each GST order gets an invoice number when it is placed."}
              </p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
