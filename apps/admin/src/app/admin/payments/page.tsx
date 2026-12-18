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
import { revalidateStorefront } from "@/lib/storefront";
import { useT } from "@/lib/i18n/I18nProvider";

const VPA = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

/** UPI ID and GST on website orders (both owner-only to change). */
export default function PaymentsSettingsPage() {
  const { branchSettings, reloadBranchSettings, isOwner, isManager, billing } = useAdmin();
  const t = useT();
  const [gstr1Open, setGstr1Open] = useState(false);
  const [dayCloseOpen, setDayCloseOpen] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  // UPI ID
  const [upi, setUpi] = useState(branchSettings.upi_vpa ?? "");
  const [upiSaving, setUpiSaving] = useState(false);
  async function saveUpi() {
    setMessage(null);
    const v = upi.trim();
    if (v && !VPA.test(v)) return setMessage({ tone: "error", text: t("ps.errUpi") });
    setUpiSaving(true);
    try {
      await apiPost("settings/upi", { upi_vpa: v || null });
    } catch (err) {
      setUpiSaving(false);
      return setMessage({ tone: "error", text: errorText(err) });
    }
    setUpiSaving(false);
    const [, refreshed] = await Promise.all([reloadBranchSettings(), revalidateStorefront(["storefront"])]);
    setMessage(refreshed ? { tone: "success", text: v ? t("ps.upiSaved") : t("ps.upiRemoved") } : { tone: "error", text: t("save.refreshFailed") });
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
                ? on ? t("ps.inclOnMsg") : t("ps.inclOffMsg")
                : on ? t("ps.addOnMsg") : t("ps.addOffMsg"),
            }
          : { tone: "error", text: t("save.refreshFailed") }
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
        ? t("ps.confirmInclusive")
        : t("ps.confirmOnTop")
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
    if (gstinValue && !isGstin(gstinValue)) return setMessage({ tone: "error", text: t("co.errGstin") });
    if (!gstinValue && billing.gstinRequired && !window.confirm(t("ps.confirmRemoveGstin"))) return;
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
        title={t("nav.payments")}
        description={t("ps.description")}
        actions={
          isManager ? (
            <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setDayCloseOpen(true)}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink-muted hover:text-ink"
            >
              <CalendarCheck2 className="size-4" aria-hidden /> {t("orders.dayClose")}
            </button>
            {billing.gstDocs && (
            <button
              type="button"
              onClick={() => setGstr1Open(true)}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink-muted hover:text-ink"
            >
              <FileText className="size-4" aria-hidden /> {t("orders.gstSummary")}
            </button>
            )}
            </div>
          ) : undefined
        }
      />
      <Gstr1Modal open={gstr1Open} onClose={() => setGstr1Open(false)} />
      <DailyCloseModal open={dayCloseOpen} onClose={() => setDayCloseOpen(false)} />

      <div className="space-y-4">
        {!isOwner && <Notice tone="info">{t("ps.ownerOnly")}</Notice>}
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
        {billing.gstinUnknown && (
          <Notice tone="error">{t("ps.gstinUnknown")}</Notice>
        )}
        {billing.gstinRequired && !billing.outletGstin && !billing.gstinUnknown && (
          <Notice tone="error">{t("ps.noGstin")} {isOwner ? t("ps.addBelow") : t("ps.askOwner")}</Notice>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardTitle icon={<BadgeCheck className="size-4 text-brand-text" aria-hidden />}>{t("ps.registration")}</CardTitle>
            <Field
              label={t("ps.outletGstin")}
              htmlFor="gstin"
              hint={t("ps.gstinHint")}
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
            {isGstin(gstinValue) && <p className="mt-2 text-xs text-ink-subtle">{t("ps.state", { state: gstState(gstinValue) ?? t("ps.unknownState") })}</p>}
            {isOwner && (
              <button
                type="button"
                onClick={() => void saveGstin()}
                disabled={gstinSaving || !!billing.gstinUnknown || gstinValue === savedGstin}
                className="mt-3 flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover disabled:opacity-60"
              >
                {gstinSaving ? <Spinner /> : <Save className="size-4" aria-hidden />} {t("ps.saveGstin")}
              </button>
            )}
          </Card>

          <Card>
            <CardTitle icon={<Wallet className="size-4 text-brand-text" aria-hidden />}>{t("ps.upiPayments")}</CardTitle>
            <Field label={t("ps.upiId")} htmlFor="upi" hint={t("ps.upiHint")}>
              <input id="upi" value={upi} onChange={(e) => setUpi(e.target.value)} disabled={!isOwner || upiSaving} placeholder="floresta@okaxis" autoComplete="off" className={cn(inputClass, "font-mono")} />
            </Field>
            <p className="mt-3 text-xs text-ink-subtle">{t("ps.upiMark")}</p>
            {isOwner && (
              <button
                type="button"
                onClick={() => void saveUpi()}
                disabled={upiSaving || !upiChanged}
                className="mt-3 flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover disabled:opacity-60"
              >
                {upiSaving ? <Spinner /> : <Save className="size-4" aria-hidden />} {t("ps.saveUpi")}
              </button>
            )}
          </Card>

          <Card>
            <CardTitle
              icon={<Receipt className="size-4 text-brand-text" aria-hidden />}
              action={
                webGst !== null && webGst !== undefined ? (
                  <Toggle checked={webGst} onChange={(v) => void toggleWebGst(v)} label={billing.gstInclusive ? t("ps.showWebGst") : t("ps.addWebGst")} disabled={!isOwner || gstSaving} />
                ) : undefined
              }
            >
              {t("ps.webGst")}
            </CardTitle>
            <div className="mb-3">
              <p className="mb-1.5 text-xs font-semibold text-ink-muted">{t("ps.menuPrices")}</p>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("ps.howGst")}>
                {(
                  [
                    [true, "ps.include", "ps.includeHint"],
                    [false, "ps.onTop", "ps.onTopHint"],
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
                      {t(label)}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug">{t(hint)}</span>
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-ink-subtle">{t("ps.applies")}</p>
            </div>
            {webGst === undefined ? (
              <Spinner />
            ) : webGst === null ? (
              <p className="text-sm text-ink-muted">{t("ps.migration")}</p>
            ) : (
              <p className="text-sm text-ink-muted">
                {billing.gstInclusive ? (webGst ? t("ps.inclOn") : t("ps.inclOff")) : webGst ? t("ps.addOn") : t("ps.addOff")}{" "}
                {billing.invoiceOnDemand ? t("ps.onDemand") : t("ps.atPlacing")}
              </p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
