import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { upiPayLink } from "@shared/lib/upi";
import { UpiQr } from "@shared/components/ui/UpiQr";

describe("UPI payment link and QR", () => {
  const link = upiPayLink({ vpa: "floresta@okaxis", payee: "Floresta", amount: 451.5, note: "Order FL-13" });

  it("carries payee, exact amount and the order note, spaces as %20", () => {
    expect(link).toBe("upi://pay?pa=floresta%40okaxis&pn=Floresta&am=451.50&cu=INR&tn=Order%20FL-13");
  });

  it("renders a black-on-white QR locally, with an accessible label", () => {
    const svg = renderToStaticMarkup(createElement(UpiQr, { link, label: "UPI QR code" }));
    expect(svg).toContain('aria-label="UPI QR code"');
    expect(svg).toMatch(/<path d="M\d+ \d+h1v1h-1z/);
    expect(svg).toContain("#ffffff");
  });
});
