/** CSV export for admin tables (opens cleanly in Excel and Google Sheets). */

type Cell = string | number | null | undefined;

const escape = (v: Cell) => {
  const s = v == null ? "" : String(v);
  // Quote when needed; neutralise spreadsheet formulas (=, +, -, @, tab, carriage return) in user-entered text
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function toCsv(header: string[], rows: Cell[][]): string {
  return [header, ...rows].map((r) => r.map(escape).join(",")).join("\r\n");
}

/** Downloads a CSV in the browser. The BOM makes Excel read ₹ and Bengali names correctly. */
export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
