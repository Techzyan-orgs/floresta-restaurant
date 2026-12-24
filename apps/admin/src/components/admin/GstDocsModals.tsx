"use client";

import { Download, FileText, Printer } from "lucide-react";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { OrderHoldNotice, useOrderHold } from "@/components/admin/OrderHold";
import type { SacSummary } from "@/lib/admin/reports";
import { Loading, Notice, Spinner, errorText, inputClass, useLoader } from "@/components/admin/ui";
import { Modal } from "@shared/components/ui/Modal";
import { cn, formatINR } from "@shared/lib/format";
import { apiGet, apiPost } from "@/lib/api";
import { isGstin } from "@/lib/admin/billing";
import { printCreditNote } from "@/lib/admin/bill";
import { downloadCsv, toCsv } from "@/lib/admin/csv";
import { fmtDateTime, type CreditNoteRow, type OrderRow } from "@/lib/admin/types";
import { useT } from "@/lib/i18n/I18nProvider";
import { customerLabel, intlLocale } from "@/lib/i18n/labels";

/**
 * GST documents (migration 0025):
 *   GenerateBillModal: "Generate bill", optionally billed to a business (name, GSTIN, address);
 *   CreditNotesModal:  credit notes against an issued invoice (managers), with printing;
 *   Gstr1Modal:        the GSTR-1 summary of a month (managers), with a CSV for the accountant.
 * The database does the numbering and the GST maths; these screens only collect and show.
 */

const newKey = (p: string) => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
const label = "mb-1 block text-xs font-semibold text-ink-muted";
const primary =
  "flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card transition hover:bg-brand-hover disabled:opacity-50";

// -----------------------------------------------------------------------------
// Generate bill
// -----------------------------------------------------------------------------
/**
 * `business`: offer the business-customer (GSTIN) section (outlets with GST documents).
 * `afterPaid`: opened right after a payment was recorded, so say so; "Not now" leaves the
 * order without a bill, as before.
 */
export function GenerateBillModal({ order, onClose, onIssued, business = true, afterPaid = false }: { order: OrderRow | null; onClose: () => void; onIssued: (invoiceNo: string, order: OrderRow) => void; business?: boolean; afterPaid?: boolean }) {
  return (
    <Modal open={!!order} onClose={onClose} labelledBy="gen-bill-title" size="lg">
      {order && <GenerateBill key={order.id} order={order} onClose={onClose} onIssued={onIssued} business={business} afterPaid={afterPaid} />}
    </Modal>
  );
}

function GenerateBill({ order, onClose, onIssued, business, afterPaid }: { order: OrderRow; onClose: () => void; onIssued: (invoiceNo: string, order: OrderRow) => void; business: boolean; afterPaid: boolean }) {
  const t = useT();
  const existing = order.attributes?.buyer;
  const hold = useOrderHold(order, "bill");
  const [asBusiness, setAsBusiness] = useState(!!existing);
  const [buyer, setBuyer] = useState({ name: existing?.name ?? "", gstin: existing?.gstin ?? "", address: existing?.address ?? "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const filled = business && asBusiness && (buyer.name.trim() || buyer.gstin.trim() || buyer.address.trim());
    if (filled && buyer.gstin.trim() && !isGstin(buyer.gstin)) return setError(t("co.errGstin"));
    if (filled && buyer.name.trim().length < 2) return setError(t("co.errBusiness"));
    setBusy(true);
    try {
      const want = filled ? { name: buyer.name.trim(), gstin: buyer.gstin.trim().toUpperCase(), address: buyer.address.trim() } : null;
      if (business && (want || existing)) await apiPost("orders/buyer", { orderId: order.id, buyer: want });
      const r = await apiPost<{ invoice_no: string }>("orders/invoice", { orderId: order.id });
      onIssued(r.invoice_no, order);
      onClose();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h2 id="gen-bill-title" className="font-display text-lg font-semibold text-ink">
          {t("gb.title", { ref: order.order_ref })}
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          {t("gb.body", { customer: customerLabel(t, order), total: formatINR(Number(order.total)) })}
        </p>
      </div>
      {afterPaid && <Notice tone="info">{t("gb.afterPaid")}</Notice>}
      {business && (
      <div>
        <label className="flex items-center gap-2 text-sm font-semibold text-ink">
          <input type="checkbox" checked={asBusiness} onChange={(e) => setAsBusiness(e.target.checked)} className="size-4 accent-(--brand)" />
          {t("co.billToBusiness")}
        </label>
        <p className="mt-0.5 text-xs text-ink-subtle">{t("gb.businessHint")}</p>
        {asBusiness && (
          <div className="mt-2 space-y-2">
            <input value={buyer.name} onChange={(e) => setBuyer({ ...buyer, name: e.target.value })} maxLength={100} placeholder={t("co.businessName")} aria-label={t("co.businessName")} className={inputClass} />
            <input
              value={buyer.gstin}
              onChange={(e) => setBuyer({ ...buyer, gstin: e.target.value.toUpperCase() })}
              maxLength={15}
              placeholder={t("co.gstinOptional")}
              aria-label={t("co.businessGstin")}
              className={cn(inputClass, "font-mono")}
            />
            <input value={buyer.address} onChange={(e) => setBuyer({ ...buyer, address: e.target.value })} maxLength={200} placeholder={t("co.addressOptional")} aria-label={t("co.businessAddress")} className={inputClass} />
          </div>
        )}
      </div>
      )}
      <OrderHoldNotice hold={hold} />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <button type="submit" disabled={busy || !hold.ready} className={cn(primary, "sm:w-auto")}>
          {busy ? <Spinner className="size-4" /> : <FileText className="size-4" aria-hidden />} {t("no.generateBill")}
        </button>
        <button type="button" onClick={onClose} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-ink-muted hover:bg-surface-2">
          {t("gb.notNow")}
        </button>
      </div>
    </form>
  );
}

// -----------------------------------------------------------------------------
// Credit notes
// -----------------------------------------------------------------------------
export function CreditNotesModal({ order, onClose, onChanged }: { order: OrderRow | null; onClose: () => void; onChanged: () => void }) {
  return (
    <Modal open={!!order} onClose={onClose} labelledBy="credit-notes-title" size="lg">
      {order && <CreditNotes key={order.id} order={order} onChanged={onChanged} />}
    </Modal>
  );
}

function CreditNotes({ order, onChanged }: { order: OrderRow; onChanged: () => void }) {
  const { billing } = useAdmin();
  const t = useT();
  const [rows, setRows] = useState<CreditNoteRow[] | null>(null);
  const credited = rows ? rows.reduce((s, r) => s + Number(r.amount), 0) : Number(order.attributes?.credited ?? 0);
  const left = Math.max(0, Math.round((Number(order.total) - credited) * 100) / 100);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idemKey = useRef(newKey("cn"));
  const hold = useOrderHold(order, "credit_note", onChanged);

  const load = useCallback(async () => {
    try {
      const r = await apiGet<{ creditNotes: CreditNoteRow[] }>("orders/credit-notes", { orderId: order.id });
      setRows(r.creditNotes);
    } catch (err) {
      setError(errorText(err));
      setRows([]);
    }
  }, [order.id]);
  useLoader(load);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const typed = amount.trim();
    const n = typed ? Number(typed) : left;
    if (typed && (!/^\d+(\.\d{1,2})?$/.test(typed) || !(n > 0))) return setError(t("cn.errAmount"));
    if (n > left) return setError(t("cn.errTooMuch", { amount: formatINR(left) }));
    if (reason.trim().length < 2) return setError(t("cn.errReason"));
    setBusy(true);
    try {
      await apiPost("orders/credit-notes", { orderId: order.id, reason: reason.trim(), ...(typed ? { amount: n } : {}), idempotency_key: idemKey.current });
      idemKey.current = newKey("cn");
      setAmount("");
      setReason("");
      await load();
      onChanged();
    } catch (err) {
      setError(errorText(err));
      idemKey.current = newKey("cn");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 id="credit-notes-title" className="font-display text-lg font-semibold text-ink">
          {t("cn.title", { invoice: order.attributes?.invoice_no ?? "" })}
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          {t("cn.summary", { ref: order.order_ref, bill: formatINR(Number(order.total)), credited: formatINR(credited) })} <strong>{t("cn.left", { amount: formatINR(left) })}</strong>
        </p>
      </div>
      <OrderHoldNotice hold={hold} />
      {rows === null ? (
        <Loading />
      ) : rows.length === 0 ? (
        <p className="text-sm text-ink-subtle">{t("cn.none")}</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">
                  <span className="font-mono">{r.note_no}</span> · {formatINR(Number(r.amount))}
                </p>
                <p className="truncate text-xs text-ink-subtle">
                  {r.reason} · {fmtDateTime(r.created_at)}
                  {r.created_by_name ? ` · ${r.created_by_name}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => printCreditNote(order, r, billing.supplierGstin)}
                className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface-2"
              >
                <Printer className="size-3.5" aria-hidden /> {t("common.print")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {left > 0 && (
        <form onSubmit={submit} className="space-y-3 rounded-xl border border-line bg-surface-2 p-3">
          <h3 className="text-sm font-bold text-ink">{t("cn.new")}</h3>
          <div className="grid gap-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
            <div>
              <label htmlFor="cn-amount" className={label}>
                {t("pay.amount")}
              </label>
              <input id="cn-amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder={String(left)} className={inputClass} />
            </div>
            <div>
              <label htmlFor="cn-reason" className={label}>
                {t("cn.reason")}
              </label>
              <input id="cn-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder={t("cn.reasonPlaceholder")} className={inputClass} />
            </div>
          </div>
          <p className="text-xs text-ink-subtle">{t("cn.hint")}</p>
          {error && <Notice tone="error">{error}</Notice>}
          <button type="submit" disabled={busy || !hold.ready} className={primary}>
            {busy && <Spinner className="size-4" />} {t("cn.issue", { amount: formatINR(amount.trim() ? Number(amount) || 0 : left) })}
          </button>
        </form>
      )}
      {left <= 0 && error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

// -----------------------------------------------------------------------------
// GSTR-1 summary
// -----------------------------------------------------------------------------
interface RateRow {
  rate: number;
  taxable: number;
  cgst: number;
  sgst: number;
}
interface Gstr1 {
  from: string;
  to: string;
  documents: { nature: string; from: string; to: string; total: number; cancelled: number }[];
  b2b: { invoice_no: string; date: string; buyer_gstin: string; buyer_name: string; value: number; rates: RateRow[] }[];
  b2c_by_rate: RateRow[];
  nil_rated: number;
  credit_notes: { note_no: string; date: string; invoice_no: string; buyer_gstin: string | null; reason: string; value: number; taxable: number; cgst: number; sgst: number }[];
}

const monthStart = (offset: number) => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + offset, 1);
};
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const monthRange = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return { from: ymd(new Date(y, m - 1, 1)), to: ymd(new Date(y, m, 0)) };
};

export function Gstr1Modal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} labelledBy="gstr1-title" size="2xl">
      {open && <Gstr1Summary />}
    </Modal>
  );
}

function Gstr1Summary() {
  const t = useT();
  // Last month by default: GSTR-1 is filed for the month just ended
  const [month, setMonth] = useState(() => ymd(monthStart(-1)).slice(0, 7));
  const [data, setData] = useState<Gstr1 | null>(null);
  const [sac, setSac] = useState<(SacSummary & { truncated: boolean }) | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setData(null);
    setSac(null);
    setError(null);
    try {
      const range = monthRange(month);
      const [g, s] = await Promise.all([apiGet<Gstr1>("orders/gstr1", range), apiGet<SacSummary & { truncated: boolean }>("orders/sac-summary", range)]);
      setSac(s);
      setData(g);
    } catch (err) {
      setError(errorText(err));
    }
  }, [month]);
  useLoader(load);

  const exportCsv = () => {
    if (!data) return;
    const rows: (string | number)[][] = [];
    for (const d of data.documents) rows.push(["Documents issued", d.nature, `${d.from} to ${d.to}`, "", `Cancelled: ${d.cancelled}`, d.total]);
    for (const b of data.b2b)
      for (const r of b.rates) rows.push(["B2B invoice", b.invoice_no, b.date, b.buyer_gstin, b.buyer_name, b.value, r.rate, r.taxable, r.cgst, r.sgst]);
    for (const r of data.b2c_by_rate) rows.push(["B2C (consumers)", "", "", "", "", "", r.rate, r.taxable, r.cgst, r.sgst]);
    if (Number(data.nil_rated) > 0) rows.push(["Nil-rated / exempt", "", "", "", "", "", 0, data.nil_rated, 0, 0]);
    for (const r of sac?.rows ?? [])
      rows.push([`SAC summary (${r.kind})`, r.sac, "", "", r.description, r.value, r.rate, r.taxable, r.cgst, r.sgst, "NA", r.invoices]);
    for (const c of data.credit_notes) rows.push(["Credit note", c.note_no, c.date, c.buyer_gstin ?? "", `against ${c.invoice_no}: ${c.reason}`, c.value, "", c.taxable, c.cgst, c.sgst]);
    downloadCsv(
      `floresta-gstr1-${month}.csv`,
      toCsv(["Section", "Number / SAC", "Date / range", "GSTIN", "Name / note", "Value / count", "Rate %", "Taxable value", "CGST", "SGST", "UQC", "Invoices"], rows)
    );
  };

  const sum = (rs: RateRow[], k: keyof RateRow) => rs.reduce((s, r) => s + Number(r[k]), 0);
  const months = Array.from({ length: 13 }, (_, i) => ymd(monthStart(-i)).slice(0, 7));
  const monthLabel = (ym: string) => new Intl.DateTimeFormat(intlLocale(t), { month: "long", year: "numeric" }).format(new Date(`${ym}-01T00:00:00`));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="gstr1-title" className="font-display text-lg font-semibold text-ink">
            {t("g1.title")}
          </h2>
          <p className="text-xs text-ink-subtle">{t("g1.hint")}</p>
        </div>
        <div className="flex items-center gap-2">
          <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label={t("g1.month")} className={cn(inputClass, "w-auto")}>
            {months.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!data}
            onClick={exportCsv}
            className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-muted hover:text-ink disabled:opacity-50"
          >
            <Download className="size-3.5" aria-hidden /> CSV
          </button>
        </div>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <Loading />}
      {data && (
        <div className="space-y-4 text-sm">
          <Section title={t("g1.documents")}>
            {data.documents.length === 0 ? (
              <p className="text-ink-subtle">{t("g1.noDocuments")}</p>
            ) : (
              <Table head={[t("g1.colDocument"), t("g1.colFrom"), t("g1.colTo"), t("g1.colTotal"), t("g1.colCancelled")]} rows={data.documents.map((d) => [d.nature, d.from, d.to, d.total, d.cancelled])} />
            )}
          </Section>
          <Section title={t("g1.b2c")}>
            {data.b2c_by_rate.length === 0 ? (
              <p className="text-ink-subtle">{t("g1.none")}</p>
            ) : (
              <Table
                head={[t("g1.colRate"), t("g1.colTaxable"), "CGST", "SGST"]}
                rows={[
                  ...data.b2c_by_rate.map((r) => [`${r.rate}%`, formatINR(Number(r.taxable)), formatINR(Number(r.cgst)), formatINR(Number(r.sgst))]),
                  [t("g1.colTotal"), formatINR(sum(data.b2c_by_rate, "taxable")), formatINR(sum(data.b2c_by_rate, "cgst")), formatINR(sum(data.b2c_by_rate, "sgst"))],
                ]}
              />
            )}
            {Number(data.nil_rated) > 0 && <p className="mt-1 text-xs text-ink-muted">{t("g1.nilRated", { amount: formatINR(Number(data.nil_rated)) })}</p>}
          </Section>
          <Section title={t("g1.b2b")}>
            {data.b2b.length === 0 ? (
              <p className="text-ink-subtle">{t("g1.none")}</p>
            ) : (
              <Table
                head={[t("g1.colInvoice"), t("g1.colDate"), "GSTIN", t("g1.colBusiness"), t("g1.colValue")]}
                rows={data.b2b.map((b) => [b.invoice_no, b.date, b.buyer_gstin, b.buyer_name, formatINR(Number(b.value))])}
              />
            )}
          </Section>
          <Section title={t("g1.sac")}>
            {!sac || sac.rows.length === 0 ? (
              <p className="text-ink-subtle">{t("g1.none")}</p>
            ) : (
              <Table
                head={[t("g1.colType"), "SAC", t("g1.colDescription"), t("g1.colRate"), t("g1.colInvoices"), t("g1.colTaxable"), "CGST", "SGST", t("g1.colTotalValue")]}
                rows={[
                  ...sac.rows.map((r) => [r.kind, r.sac, r.description || "—", `${r.rate}%`, r.invoices, formatINR(r.taxable), formatINR(r.cgst), formatINR(r.sgst), formatINR(r.value)]),
                  [t("g1.colTotal"), "", "", "", "", formatINR(sac.totals.taxable), formatINR(sac.totals.cgst), formatINR(sac.totals.sgst), formatINR(sac.totals.value)],
                ]}
              />
            )}
            <p className="mt-1 text-xs text-ink-muted">
              {t("g1.uqc")}
            </p>
            {sac && sac.review.length > 0 && (
              <Notice tone="error">
                {t("g1.review", { list: sac.review.map((r) => `${r.invoice_no} (${r.reason})`).join("; ") })}
              </Notice>
            )}
            {sac?.truncated && <Notice tone="error">{t("g1.truncated")}</Notice>}
          </Section>
          <Section title={t("g1.creditNotes")}>
            {data.credit_notes.length === 0 ? (
              <p className="text-ink-subtle">{t("g1.none")}</p>
            ) : (
              <Table
                head={[t("g1.colCreditNote"), t("g1.colDate"), t("g1.colInvoice"), t("g1.colValue"), "CGST + SGST"]}
                rows={data.credit_notes.map((c) => [c.note_no, c.date, c.invoice_no, formatINR(Number(c.value)), formatINR(Number(c.cgst) + Number(c.sgst))])}
              />
            )}
          </Section>
        </div>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted">{title}</h3>
      {children}
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-left text-xs">
        <thead className="bg-surface-2 text-ink-muted">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className={cn("px-3 py-1.5 text-ink", j > 0 && "tabular-nums")}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
