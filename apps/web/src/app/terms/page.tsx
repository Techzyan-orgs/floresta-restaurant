import type { Metadata } from "next";
import Link from "next/link";
import { LegalContact, LegalPage } from "@/components/legal/LegalPage";
import { site } from "@shared/config/site";

export const metadata: Metadata = {
  title: "Terms of use",
  description: `Terms for ordering, booking and using the ${site.name} website.`,
  alternates: { canonical: "/terms" },
};

/** DRAFT: have the owner (or their advisor) confirm it before launch. */
export default function TermsPage() {
  return (
    <LegalPage title="Terms of use">
      <p>
        These terms apply when you use this website to view our menu, place an order or request a booking with {site.name}, run by{" "}
        {site.legal.businessName}.
      </p>

      <h2>Menu and prices</h2>
      <p>
        Prices are in Indian rupees and include applicable taxes unless shown otherwise. Dishes, prices and photos may change, and photos are
        illustrative. The amount shown when your order is confirmed is the amount payable.
      </p>

      <h2>Placing an order</h2>
      <ul>
        <li>An order is a request until our kitchen accepts it. We may call you to confirm details.</li>
        <li>We may decline an order, for example if a dish has sold out, the address is outside our delivery area, or the details look incorrect.</li>
        <li>Coupons apply only as described in the offer, cannot be combined unless stated, and have no cash value.</li>
        <li>Please tell us about allergies in the order notes or by phone. Our kitchen handles nuts, dairy, gluten, eggs, fish and shellfish.</li>
      </ul>

      <h2>Payment</h2>
      <p>
        You can pay on delivery or at the counter, or by UPI. A UPI payment is matched to your order by our staff; keep your UPI reference until the
        order is complete.
      </p>

      <h2>Bookings</h2>
      <p>A booking request is confirmed only when we call or message you. Please let us know if your plans change.</p>

      <h2>Cancellations and refunds</h2>
      <p>
        See our <Link href="/refund-policy">cancellation &amp; refund policy</Link>.
      </p>

      <h2>Fair use</h2>
      <p>
        Do not place fake orders or bookings, misuse coupons, or try to disrupt the website. We may block numbers or connections that do. These terms
        are governed by the laws of India, and the courts of Kolkata have jurisdiction.
      </p>

      <LegalContact />
    </LegalPage>
  );
}
