"use client";

import qrcode from "qrcode-generator";
import { useMemo } from "react";

/**
 * A UPI payment link as a QR code, drawn here in the browser (no outside QR service sees
 * the UPI ID, amount or order number). Any UPI app (GPay, PhonePe, Paytm, BHIM…) scans it
 * and opens the payment with the amount and note filled in. Black on white with a quiet
 * zone, whatever the site theme, so every scanner reads it.
 */
export function UpiQr({ link, label, size = 208 }: { link: string; label: string; size?: number }) {
  const { count, path } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(link, "Byte");
    qr.make();
    const n = qr.getModuleCount();
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
    return { count: n + 8, path: d };
  }, [link]);
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${count} ${count}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      style={{ background: "#ffffff", borderRadius: 12, display: "block" }}
    >
      <path d={path} fill="#000000" />
    </svg>
  );
}
