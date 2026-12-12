import { site } from "@shared/config/site";
import { formatINR } from "@shared/lib/format";
import type { GstBreakdown, StoredCharge } from "./billing";
import { PAYMENT_MODE_LABEL, orderTypeLabel, paymentProgress, type OrderRow } from "./types";

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const NO_PHONE = "0000000000";

const istDateTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(
    new Date(iso)
  );

/** A 14-digit FSSAI number / 15-character GSTIN, not a placeholder */
const realFssai = (v: string) => /^\d{14}$/.test(v.trim());
const realGstin = (v: string) => /^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$/.test(v.trim().toUpperCase());

/**
 * A printable bill sized for an 80 mm thermal receipt printer (72 mm printable band), for one order, as a
 * complete HTML document. Every figure comes from what the database stored on
 * the order; nothing is recalculated here. GST lines appear only when the bill
 * carries GST (attributes.gst); it is a tax invoice only once it has a number.
 * Tax-inclusive bills show the GST inside the total; custom orders show their
 * fields and one CGST/SGST pair per rate; part payments show received and due.
 */
export function buildBillHtml(order: OrderRow, opts: { printedAt?: Date } = {}): string {
  const a = (order.attributes ?? {}) as NonNullable<OrderRow["attributes"]>;
  const gst = a.gst as GstBreakdown | undefined;
  const charges = (a.extra_charges ?? []) as StoredCharge[];
  const items = order.order_items ?? [];
  const gstin = site.legal.gstin;
  const fssai = site.legal.fssaiLicence;
  const row = (label: string, value: string, cls = "") => `<tr class="${cls}"><td>${esc(label)}</td><td class="r">${esc(value)}</td></tr>`;

  const itemRows = items
    .map(
      (it) =>
        `<tr><td>${esc(it.item_name)}${it.variant_label ? ` <span class="m">(${esc(it.variant_label)})</span>` : ""}</td>` +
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
  const progress = paymentProgress(order);
  if (progress.partial) {
    money.push(row("Received", formatINR(progress.paid)));
    money.push(row("Balance due", formatINR(progress.due)));
  }

  const paid = order.payment_status === "paid";
  const custom = order.order_type === "custom" ? a.custom : undefined;
  const meta = [
    gst && a.invoice_no
      ? `<div><b>Tax invoice No.</b> ${esc(a.invoice_no)}</div>${a.invoice_at ? `<div>Invoice date: ${esc(istDateTime(a.invoice_at))}</div>` : ""}<div>Order ${esc(order.order_ref)}</div>`
      : `<div><b>Bill</b> ${esc(order.order_ref)}</div>`,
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
<style>
  /* 80 mm thermal roll: the paper is 80 mm wide, the printable band ~72 mm. One continuous page, no browser margins. */
  @page { size: 80mm auto; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { width: 80mm; }
  body { font: 12px/1.35 ui-monospace, "Cascadia Mono", Consolas, monospace; color: #000; margin: 0; padding: 3mm 4mm 6mm; overflow-wrap: anywhere; }
  table { table-layout: auto; }
  /* Item lines: fixed columns that fit the 72 mm band; the dish name takes the rest and wraps */
  table.items { table-layout: fixed; font-size: 11px; }
  table.items col.q { width: 8mm; } table.items col.p { width: 16mm; } table.items col.a { width: 18mm; }
  table.items th, table.items td { overflow-wrap: anywhere; }
  table.items th + th, table.items td + td { padding-left: 1.5mm; }
  th { white-space: nowrap; }
  tr, .stamp, h1 { break-inside: avoid; page-break-inside: avoid; }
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
</style></head>
<body>
  <h1>${esc(site.name.toUpperCase())}</h1>
  <div class="ctr small">${site.contact.addressLines.map(esc).join("<br>")}<br>${esc(site.contact.phoneDisplay)}</div>
  ${gst && realGstin(gstin) ? `<div class="ctr small">GSTIN: ${esc(gstin.toUpperCase())}</div>` : ""}
  ${realFssai(fssai) ? `<div class="ctr small">FSSAI Lic. No. ${esc(fssai)}</div>` : ""}
  <hr>
  ${meta}
  <hr>
  <table class="items"><colgroup><col><col class="q"><col class="p"><col class="a"></colgroup><thead><tr><th>${custom ? "Description" : "Item"}</th><th class="c">Qty</th><th class="r">Rate</th><th class="r">Amt</th></tr></thead><tbody>${itemRows}</tbody></table>
  <hr>
  <table><tbody>${money.join("")}</tbody></table>
  <div class="ctr">
    <span class="stamp">${paid ? `PAID · ${esc(PAYMENT_MODE_LABEL[order.payment_mode])}` : order.payment_status === "refunded" ? "REFUNDED" : progress.partial ? "PART PAID" : "PAYMENT DUE"}</span>
  </div>
  ${gst?.inclusive ? `<div class="ctr small m" style="margin-top:6px">Prices include GST.</div>` : gst || Number(order.tax_amount) > 0 ? "" : `<div class="ctr small m" style="margin-top:6px">Prices include applicable taxes.</div>`}
  <hr>
  <div class="ctr">${custom ? "Thank you!" : "Thank you for dining in the forest!"}</div>
  <div class="ctr small m">Printed ${esc(istDateTime((opts.printedAt ?? new Date()).toISOString()))}</div>
</body></html>`;
}

/** Opens the bill in a new tab and shows the print dialog. Returns false if the browser blocked the tab. */
export function printBill(order: OrderRow): boolean {
  const w = window.open("", "_blank", "width=420,height=720");
  if (!w) return false;
  w.document.open();
  w.document.write(buildBillHtml(order));
  w.document.close();
  w.focus();
  // Let the page lay out before the dialog opens
  setTimeout(() => w.print(), 250);
  return true;
}
