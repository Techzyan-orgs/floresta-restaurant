import { site } from "@shared/config/site";
import { formatINR } from "@shared/lib/format";
import { qrPath } from "@shared/lib/qr";
import { upiPayLink } from "@shared/lib/upi";
import { RESTAURANT_SAC, gstState, isGstin, quantityLabel, type GstBreakdown, type StoredCharge } from "./billing";
import type { DailyClose } from "./reports";
import { PAYMENT_MODE_LABEL, orderTypeLabel, paymentProgress, type CreditNoteRow, type OrderRow } from "./types";

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const NO_PHONE = "0000000000";

const BILL_STYLE = `<style>
  /* 80 mm thermal roll: the paper is 80 mm wide, the printable band ~72 mm. One continuous page, no browser margins.
     7 mm each side keeps the text inside printers whose band starts a little in from the edge. */
  @page { size: 80mm auto; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { width: 80mm; }
  body { font: 12px/1.35 ui-monospace, "Cascadia Mono", Consolas, monospace; color: #000; margin: 0; padding: 3mm 7mm 6mm; overflow-wrap: anywhere; }
  table { table-layout: auto; }
  /* Item lines: fixed columns that fit the 72 mm band; the dish name takes the rest and wraps */
  table.items { table-layout: fixed; font-size: 11px; }
  table.items col.q { width: 8mm; } table.items col.qn { width: 11mm; } table.items col.p { width: 16mm; } table.items col.a { width: 18mm; }
  table.items th, table.items td { overflow-wrap: anywhere; }
  table.items th + th, table.items td + td { padding-left: 1.5mm; }
  th { white-space: nowrap; }
  tr, .stamp, h1, .payqr { break-inside: avoid; page-break-inside: avoid; }
  .payqr { margin-top: 8px; }
  img { max-width: 100%; }
  h1 { font-size: 18px; margin: 0; text-align: center; letter-spacing: .05em; }
  .ctr { text-align: center; } .m { color: #444; } .small { font-size: 10.5px; }
  hr { border: 0; border-top: 1px dashed #000; margin: 8px 0; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-weight: 700; border-bottom: 1px dashed #000; padding: 2px 0; }
  td { padding: 2px 0; vertical-align: top; }
  .r { text-align: right; white-space: nowrap; } .c { text-align: center; }
  tr.sep td { border-top: 1px dashed #000; padding-top: 4px; }
  tr.total td { border-top: 1px solid #000; font-size: 14px; font-weight: 700; padding-top: 4px; }
  .stamp { display: inline-block; border: 1.5px solid #000; padding: 2px 8px; font-weight: 700; letter-spacing: .1em; margin-top: 6px; }
  .m { color: #000; } /* thermal printers have no grey: keep everything solid black */
  @media screen { body { margin: 16px auto; box-shadow: 0 0 0 1px #ddd; } }
</style>`;

const istDateTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(
    new Date(iso)
  );

/** A 14-digit FSSAI number / 15-character GSTIN, not a placeholder */
const realFssai = (v: string) => /^\d{14}$/.test(v.trim());
/** The GSTIN to print: the outlet's (from the portal context) when given, else the site's. "" = none valid. */
const supplierGstin = (given: string | null | undefined) => {
  const v = (given === undefined ? site.legal.gstin : given) ?? "";
  return isGstin(v) ? v.trim().toUpperCase() : "";
};

/**
 * A printable bill sized for an 80 mm thermal receipt printer (72 mm printable band), for one order, as a
 * complete HTML document. Every figure comes from what the database stored on
 * the order; nothing is recalculated here. GST lines appear only when the bill
 * carries GST (attributes.gst); it is a tax invoice only once it has a number.
 * Tax-inclusive bills show the GST inside the total; custom orders show their
 * fields and one CGST/SGST pair per rate; part payments show received and due.
 * Without a valid supplier GSTIN it is never titled a tax invoice (or bill of supply):
 * it prints as a plain bill with its number.
 */
/**
 * "Scan to pay" on an unpaid bill: a UPI QR for the amount still due, as on the portal's
 * Payment QR (same link, payee and note). Empty when the order is paid, cancelled, has
 * nothing due, or no UPI ID is saved.
 */
function payQrHtml(order: OrderRow, upiVpa: string | null | undefined, due: number): string {
  const vpa = upiVpa?.trim();
  if (!vpa || order.status === "cancelled" || order.payment_status !== "unpaid" || !(due > 0)) return "";
  const { size, path } = qrPath(upiPayLink({ vpa, payee: site.name, amount: due, note: `Order ${order.order_ref}` }));
  return `<div class="ctr payqr"><div><b>Scan to pay ${esc(formatINR(due))}</b></div><svg role="img" aria-label="UPI payment QR" viewBox="0 0 ${size} ${size}" width="150" height="150" shape-rendering="crispEdges" style="display:block;margin:4px auto;background:#fff"><path d="${path}" fill="#000"/></svg><div class="small">Any UPI app · ${esc(vpa)}</div></div>`;
}

export function buildBillHtml(order: OrderRow, opts: { printedAt?: Date; gstin?: string | null; upiVpa?: string | null } = {}): string {
  const a = (order.attributes ?? {}) as NonNullable<OrderRow["attributes"]>;
  const gst = a.gst as GstBreakdown | undefined;
  const charges = (a.extra_charges ?? []) as StoredCharge[];
  const items = order.order_items ?? [];
  const gstin = supplierGstin(opts.gstin);
  const fssai = site.legal.fssaiLicence;
  const row = (label: string, value: string, cls = "") => `<tr class="${cls}"><td>${esc(label)}</td><td class="r">${esc(value)}</td></tr>`;

  const itemRows = items
    .map(
      (it) =>
        `<tr><td>${esc(it.item_name)}${it.variant_label ? ` <span class="m">(${esc(it.variant_label)})</span>` : ""}${it.sac ? `<div class="small">SAC ${esc(it.sac)}</div>` : ""}</td>` +
        `<td class="c">${it.quantity}</td><td class="r">${esc(formatINR(Number(it.unit_price)))}</td><td class="r">${esc(formatINR(Number(it.line_total)))}</td></tr>`
    )
    .join("");

  const money: string[] = [row("Item total", formatINR(Number(order.subtotal)))];
  if (Number(order.discount_amount) > 0) money.push(row(`Discount${a.discount_reason ? ` (${a.discount_reason})` : ""}`, `−${formatINR(Number(order.discount_amount))}`));
  for (const c of charges) money.push(row(c.label, formatINR(Number(c.amount))));
  if (gst) {
    const incl = gst.inclusive ? " (incl.)" : "";
    money.push(row("Taxable value", formatINR(Number(gst.taxable)), "sep"));
    const perRate = (gst.rates ?? []).filter((r) => Number(r.rate) > 0);
    if (gst.rates && (perRate.length > 1 || gst.cgst_rate == null)) {
      for (const r of perRate) {
        money.push(row(`CGST @ ${Number(r.rate) / 2}%${incl}`, formatINR(Number(r.cgst))));
        money.push(row(`SGST @ ${Number(r.rate) / 2}%${incl}`, formatINR(Number(r.sgst))));
      }
    } else {
      money.push(row(`CGST @ ${gst.cgst_rate}%${incl}`, formatINR(Number(gst.cgst))));
      money.push(row(`SGST @ ${gst.sgst_rate}%${incl}`, formatINR(Number(gst.sgst))));
    }
  } else if (Number(order.tax_amount) > 0) {
    money.push(row("Tax", formatINR(Number(order.tax_amount))));
  }
  money.push(row("Grand total", formatINR(Number(order.total)), "total"));
  if (Number(a.credited) > 0) money.push(row("Credit notes issued", `−${formatINR(Number(a.credited))}`));
  const progress = paymentProgress(order);
  if (progress.partial) {
    money.push(row("Received", formatINR(progress.paid)));
    money.push(row("Balance due", formatINR(progress.due)));
  }

  const paid = order.payment_status === "paid";
  const custom = order.order_type === "custom" ? a.custom : undefined;
  const numbered = !!(gst && a.invoice_no);
  // A tax invoice needs the supplier's GSTIN on it (Rule 46)
  const issued = numbered && !!gstin;
  // Rule 49: a bill with no tax at all (only nil-rated or exempt lines) is a bill of supply
  const billOfSupply = issued && Number(gst!.cgst) + Number(gst!.sgst) === 0;
  const docTitle = billOfSupply ? "Bill of supply" : "Tax invoice";
  const pos = gstin ? gstState(gstin) : null;
  const anySac = items.some((it) => it.sac);
  const meta = [
    issued
      ? `<div class="ctr"><b>${docTitle.toUpperCase()}</b></div><div><b>${docTitle} No.</b> ${esc(a.invoice_no)}</div><div>Date: ${esc(istDateTime(a.invoice_at ?? order.created_at))}</div><div>Order ${esc(order.order_ref)}</div>`
      : numbered
        ? `<div><b>Bill No.</b> ${esc(a.invoice_no)}</div><div>Date: ${esc(istDateTime(a.invoice_at ?? order.created_at))}</div><div>Order ${esc(order.order_ref)}</div>`
        : `<div><b>Bill</b> ${esc(order.order_ref)}</div>`,
    issued && pos ? `<div>Place of supply: ${esc(pos)}</div>` : "",
    issued && !billOfSupply ? `<div>Reverse charge: No</div>` : "",
    issued && !custom && !anySac ? `<div>SAC ${RESTAURANT_SAC} · Restaurant service</div>` : "",
    a.buyer
      ? `<div><b>Billed to:</b> ${esc(a.buyer.name)}</div>${a.buyer.gstin ? `<div>GSTIN: ${esc(a.buyer.gstin)}</div>` : ""}${a.buyer.address ? `<div>${esc(a.buyer.address)}</div>` : ""}`
      : "",
    `<div>${esc(istDateTime(order.created_at))}</div>`,
    `<div>${esc(orderTypeLabel(order))}${a.table ? ` · ${esc(a.table)}` : ""}</div>`,
    ...(custom?.fields ?? []).map((f) => `<div>${esc(f.label)}: ${esc(f.value)}</div>`),
    order.customer_name?.trim() || (order.customer_phone && order.customer_phone !== NO_PHONE)
      ? `<div>Customer: ${[order.customer_name?.trim(), order.customer_phone && order.customer_phone !== NO_PHONE ? order.customer_phone : ""].filter(Boolean).map(esc).join(" · ")}</div>`
      : "",
    order.order_type === "delivery" && order.delivery_address ? `<div>Deliver to: ${esc(order.delivery_address)}</div>` : "",
  ].join("");

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(`${site.name} ${order.order_ref}`)}</title>
${BILL_STYLE}</head>
<body>
  <h1>${esc(site.name.toUpperCase())}</h1>
  <div class="ctr small">${site.contact.addressLines.map(esc).join("<br>")}<br>${esc(site.contact.phoneDisplay)}</div>
  ${gst && gstin ? `<div class="ctr small">GSTIN: ${esc(gstin)}</div>` : ""}
  ${realFssai(fssai) ? `<div class="ctr small">FSSAI Lic. No. ${esc(fssai)}</div>` : ""}
  <hr>
  ${meta}
  ${custom?.details?.trim() ? `<hr><div style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(custom.details.trim())}</div>` : ""}
  <hr>
  <table class="items"><colgroup><col><col class="${custom && quantityLabel(custom.category, custom.bill_type) === "Nights" ? "qn" : "q"}"><col class="p"><col class="a"></colgroup><thead><tr><th>${custom ? "Description" : "Item"}</th><th class="c">${custom ? quantityLabel(custom.category, custom.bill_type) : "Qty"}</th><th class="r">Rate</th><th class="r">Amt</th></tr></thead><tbody>${itemRows}</tbody></table>
  <hr>
  <table><tbody>${money.join("")}</tbody></table>
  <div class="ctr">
    <span class="stamp">${paid ? `PAID · ${esc(PAYMENT_MODE_LABEL[order.payment_mode])}` : order.payment_status === "refunded" ? "REFUNDED" : progress.partial ? "PART PAID" : "PAYMENT DUE"}</span>
  </div>
  ${payQrHtml(order, opts.upiVpa, progress.due)}
  ${gst?.inclusive ? `<div class="ctr small m" style="margin-top:6px">Prices include GST.</div>` : gst || Number(order.tax_amount) > 0 ? "" : `<div class="ctr small m" style="margin-top:6px">Prices include applicable taxes.</div>`}
  <hr>
  ${issued ? `<div class="ctr small m">Computer-generated ${docTitle.toLowerCase()}.</div>` : ""}
  <div class="ctr">${custom ? "Thank you!" : "Thank you for dining in the forest!"}</div>
  <div class="ctr small m">Printed ${esc(istDateTime((opts.printedAt ?? new Date()).toISOString()))}</div>
</body></html>`;
}

/**
 * A printable GST credit note (Rule 53) against an issued invoice, same 80 mm format:
 * supplier, note number and date, the original invoice, the buyer, the reason and the
 * credited taxable value and CGST/SGST per rate, as stored by the database.
 */
export function buildCreditNoteHtml(order: OrderRow, note: CreditNoteRow, opts: { printedAt?: Date; gstin?: string | null } = {}): string {
  const a = (order.attributes ?? {}) as NonNullable<OrderRow["attributes"]>;
  const gstin = supplierGstin(opts.gstin);
  const pos = gstin ? gstState(gstin) : null;
  const row = (label: string, value: string, cls = "") => `<tr class="${cls}"><td>${esc(label)}</td><td class="r">${esc(value)}</td></tr>`;
  const money: string[] = [row("Taxable value", formatINR(Number(note.gst.taxable)))];
  const rates = (note.gst.rates ?? []).filter((r) => Number(r.rate) > 0);
  for (const r of rates) {
    money.push(row(`CGST @ ${Number(r.rate) / 2}%`, formatINR(Number(r.cgst))));
    money.push(row(`SGST @ ${Number(r.rate) / 2}%`, formatINR(Number(r.sgst))));
  }
  if (!rates.length && Number(note.gst.cgst) + Number(note.gst.sgst) > 0) {
    money.push(row("CGST", formatINR(Number(note.gst.cgst))));
    money.push(row("SGST", formatINR(Number(note.gst.sgst))));
  }
  money.push(row("Total credit", formatINR(Number(note.amount)), "total"));
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(`${site.name} ${note.note_no}`)}</title>
${BILL_STYLE}</head>
<body>
  <h1>${esc(site.name.toUpperCase())}</h1>
  <div class="ctr small">${site.contact.addressLines.map(esc).join("<br>")}<br>${esc(site.contact.phoneDisplay)}</div>
  ${gstin ? `<div class="ctr small">GSTIN: ${esc(gstin)}</div>` : ""}
  <hr>
  <div class="ctr"><b>CREDIT NOTE</b></div>
  <div><b>Credit note No.</b> ${esc(note.note_no)}</div>
  <div>Date: ${esc(istDateTime(note.created_at))}</div>
  <div>Against invoice ${esc(note.invoice_no)}${a.invoice_at ? ` of ${esc(istDateTime(a.invoice_at))}` : ""}</div>
  ${pos ? `<div>Place of supply: ${esc(pos)}</div>` : ""}
  ${a.buyer ? `<div><b>Billed to:</b> ${esc(a.buyer.name)}</div>${a.buyer.gstin ? `<div>GSTIN: ${esc(a.buyer.gstin)}</div>` : ""}${a.buyer.address ? `<div>${esc(a.buyer.address)}</div>` : ""}` : order.customer_name?.trim() ? `<div>Customer: ${esc(order.customer_name.trim())}</div>` : ""}
  <div>Reason: ${esc(note.reason)}</div>
  <hr>
  <table><tbody>${money.join("")}</tbody></table>
  <hr>
  <div class="ctr small m">Computer-generated credit note.</div>
  <div class="ctr small m">Printed ${esc(istDateTime((opts.printedAt ?? new Date()).toISOString()))}</div>
</body></html>`;
}

function openAndPrint(html: string): boolean {
  const w = window.open("", "_blank", "width=420,height=720");
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  // Let the page lay out before the dialog opens
  setTimeout(() => w.print(), 250);
  return true;
}

/** Opens the credit note in a new tab and shows the print dialog. Returns false if the browser blocked the tab. */
export const printCreditNote = (order: OrderRow, note: CreditNoteRow, gstin?: string | null) => openAndPrint(buildCreditNoteHtml(order, note, { gstin }));

/** Opens the bill in a new tab and shows the print dialog. Returns false if the browser blocked the tab. */
export function printBill(order: OrderRow, gstin?: string | null, upiVpa?: string | null): boolean {
  return openAndPrint(buildBillHtml(order, { gstin, upiVpa }));
}

// ---------------------------------------------------------------------------
// Kitchen order ticket (KOT): what to cook, no prices
// ---------------------------------------------------------------------------

const istTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));

/** The kitchen's copy of an order: large type, items and notes only, straight from the stored order. */
export function buildKotHtml(order: OrderRow, opts: { printedAt?: Date } = {}): string {
  const printed = opts.printedAt ?? new Date();
  const items = order.order_items ?? [];
  const table = order.attributes?.table?.trim();
  const rows = items
    .map(
      (it) =>
        `<tr><td class="q">${esc(it.quantity)} ×</td><td>${esc(it.item_name)}${it.variant_label ? ` <span class="v">(${esc(it.variant_label)})</span>` : ""}${
          it.diet ? ` <span class="v">${esc(it.diet === "veg" ? "VEG" : "NON-VEG")}</span>` : ""
        }</td></tr>`
    )
    .join("");
  const count = items.reduce((s, it) => s + Number(it.quantity || 0), 0);
  return `<!doctype html><html><head><meta charset="utf-8"><title>KOT ${esc(order.order_ref)}</title>${BILL_STYLE}<style>
  body { font-size: 14px; }
  h1 { font-size: 22px; }
  .big { font-size: 18px; font-weight: 700; text-align: center; margin-top: 4px; }
  table.kot td { font-size: 16px; font-weight: 700; padding: 4px 0; border-bottom: 1px dashed #000; }
  table.kot td.q { width: 12mm; white-space: nowrap; }
  .v { font-size: 12px; font-weight: 400; }
  .note { border: 1.5px solid #000; padding: 4px 6px; font-size: 14px; font-weight: 700; margin-top: 8px; white-space: pre-wrap; }
</style></head><body>
<h1>KITCHEN ORDER</h1>
<div class="big">${esc(order.order_ref)} · ${esc(orderTypeLabel(order).toUpperCase())}${table ? ` · TABLE ${esc(table)}` : ""}</div>
<p class="ctr small">Ordered ${esc(istTime(order.created_at))} · Printed ${esc(istTime(printed.toISOString()))}${
    order.attributes?.created_by_name ? ` · by ${esc(order.attributes.created_by_name)}` : ""
  }</p>
<hr>
<table class="kot">${rows || `<tr><td>No items on this order.</td></tr>`}</table>
<p class="small">${count} item${count === 1 ? "" : "s"}</p>
${order.notes?.trim() ? `<div class="note">NOTE: ${esc(order.notes.trim())}</div>` : ""}
</body></html>`;
}

/** Opens the kitchen ticket and shows the print dialog. Returns false if the browser blocked the tab. */
export const printKot = (order: OrderRow) => openAndPrint(buildKotHtml(order));

// ---------------------------------------------------------------------------
// Daily closing report (80 mm)
// ---------------------------------------------------------------------------

/** Printable day-close slip; every figure is the one the report screen shows. */
export function buildDailyCloseHtml(r: DailyClose, meta: { date: string; outlet: string; printedAt?: Date }): string {
  const inr = (v: number) => esc(formatINR(v));
  const line = (a: string, b: string, cls = "") => `<tr${cls ? ` class="${cls}"` : ""}><td>${a}</td><td class="r">${b}</td></tr>`;
  const day = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(`${meta.date}T00:00:00+05:30`));
  return `<!doctype html><html><head><meta charset="utf-8"><title>Day close ${esc(meta.date)}</title>${BILL_STYLE}</head><body>
<h1>DAY CLOSE</h1>
<p class="ctr">${esc(site.name)} · ${esc(meta.outlet)}<br>${esc(day)}</p>
<hr>
<table>
${line("Orders", String(r.orders.count))}
${r.byType.map((t) => line(`&nbsp; ${esc(orderTypeLabel({ order_type: t.type, attributes: {} }))} (${t.count})`, inr(t.total))).join("")}
${line("Discounts given", inr(r.orders.discount))}
${line("GST in sales", inr(r.orders.gst))}
${line("<b>Sales</b>", `<b>${inr(r.orders.gross)}</b>`, "sep")}
${line(`Cancelled (${r.cancelled.count})`, inr(r.cancelled.total))}
${line(`Refunded (${r.refunded.count})`, inr(r.refunded.total))}
</table>
<hr>
<p><b>Money received today</b></p>
<table>
${r.received.map((m) => line(`${esc(PAYMENT_MODE_LABEL[m.method])} (${m.count})`, inr(m.amount))).join("") || line("None", inr(0))}
${line("<b>Total received</b>", `<b>${inr(r.receivedTotal)}</b>`, "sep")}
</table>
${
  r.paidNoEntry.length
    ? `<p class="small">Marked paid without an amount entry (full bill):</p><table>${r.paidNoEntry
        .map((m) => line(`${esc(PAYMENT_MODE_LABEL[m.method])} (${m.count})`, inr(m.amount)))
        .join("")}</table>`
    : ""
}
${
  r.voided.length
    ? `<hr><p><b>Voided payments</b></p><table>${r.voided.map((v) => line(`${esc(v.order_ref)} ${esc(PAYMENT_MODE_LABEL[v.method])}${v.reason ? ` · ${esc(v.reason)}` : ""}`, inr(v.amount))).join("")}</table>`
    : ""
}
<hr>
<p><b>Still due (${r.dues.length})</b></p>
<table>
${r.dues.map((d) => line(`${esc(d.order_ref)}${d.name ? ` ${esc(d.name)}` : ""}`, inr(d.due))).join("") || line("None", inr(0))}
${line("<b>Total due</b>", `<b>${inr(r.duesTotal)}</b>`, "sep")}
</table>
<hr>
<p class="ctr small">Printed ${esc(istDateTime((meta.printedAt ?? new Date()).toISOString()))}</p>
</body></html>`;
}

export const printDailyClose = (r: DailyClose, meta: { date: string; outlet: string }) => openAndPrint(buildDailyCloseHtml(r, meta));
