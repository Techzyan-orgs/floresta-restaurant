"use client";

import { useMemo } from "react";
import { qrPath } from "@shared/lib/qr";

/**
 * A UPI payment link as a QR code, drawn here in the browser (no outside QR service sees
 * the UPI ID, amount or order number). Any UPI app (GPay, PhonePe, Paytm, BHIM…) scans it
 * and opens the payment with the amount and note filled in. Black on white with a quiet
 * zone, whatever the site theme, so every scanner reads it.
 */
export function UpiQr({ link, label, size = 208 }: { link: string; label: string; size?: number }) {
  const { size: count, path } = useMemo(() => qrPath(link), [link]);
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
