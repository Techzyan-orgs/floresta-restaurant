import type { Metadata } from "next";
import { LegalContact, LegalPage } from "@/components/legal/LegalPage";
import { site } from "@shared/config/site";

export const metadata: Metadata = {
  title: "Cancellation & refund policy",
  description: `How cancellations and refunds work for ${site.name} orders and bookings.`,
  alternates: { canonical: "/refund-policy" },
};

/** DRAFT: have the owner confirm the time limits before launch. */
export default function RefundPolicyPage() {
  return (
    <LegalPage title="Cancellation & refund policy">
      <h2>Cancelling an order</h2>
      <ul>
        <li>
          You can cancel free of charge until our kitchen accepts the order. Call us on <a href={`tel:${site.contact.phoneE164}`}>{site.contact.phoneDisplay}</a>{" "}
          with your order number.
        </li>
        <li>Once the kitchen has started preparing your food, we may not be able to cancel it.</li>
        <li>If we cancel your order (for example a dish has sold out), you get a full refund of anything you paid.</li>
      </ul>

      <h2>Problems with your order</h2>
      <p>
        If something is missing, wrong or not right with your food, tell us within 2 hours of delivery or pickup, with a photo if you can. We will
        replace the item, or refund it.
      </p>

      <h2>How refunds are paid</h2>
      <p>
        Refunds for UPI payments go back to the same UPI account within 5–7 working days of approval. Cash payments are refunded in cash at the cafe
        or by UPI, as you prefer.
      </p>

      <h2>Bookings</h2>
      <p>Table and party bookings are free, so there is nothing to refund. If a party package needs an advance, its terms are agreed with you first.</p>

      <LegalContact />
    </LegalPage>
  );
}
