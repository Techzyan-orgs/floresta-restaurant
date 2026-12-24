import qrcode from "qrcode-generator";

/**
 * A QR code as one SVG path, drawn locally (no outside QR service sees the data), with a
 * 4-module quiet zone. `size` is the viewBox side in modules.
 */
export function qrPath(data: string): { size: number; path: string } {
  const qr = qrcode(0, "M");
  qr.addData(data, "Byte");
  qr.make();
  const n = qr.getModuleCount();
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
  return { size: n + 8, path: d };
}
