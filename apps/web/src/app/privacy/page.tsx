import type { Metadata } from "next";
import { LegalContact, LegalPage } from "@/components/legal/LegalPage";
import { site } from "@shared/config/site";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: `How ${site.name} collects, uses and protects your personal data.`,
  alternates: { canonical: "/privacy" },
};

/**
 * Privacy notice under the Digital Personal Data Protection Act, 2023.
 * DRAFT: have the owner (or their advisor) confirm it before launch.
 */
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <p>
        This notice explains what personal data {site.name} (&ldquo;we&rdquo;) collects through this website, why, and the choices you have. We
        follow the Digital Personal Data Protection Act, 2023 (DPDP Act). We are the data fiduciary for the data described here.
      </p>

      <h2>What we collect, and why</h2>
      <ul>
        <li>
          <strong>Orders:</strong> your name, mobile number, delivery address (for delivery), order contents, notes, coupon and payment choice. Used
          only to prepare, deliver and support your order, and kept for our accounts.
        </li>
        <li>
          <strong>Table and party bookings:</strong> your name, mobile number, date, time, number of guests, occasion and requests. Used to confirm
          and manage your booking.
        </li>
        <li>
          <strong>WhatsApp offers (only if you opt in):</strong> your WhatsApp number, optional name, and the exact consent wording you agreed to.
          Used to send occasional offers and updates. Reply STOP on WhatsApp, or ask us, to stop at any time.
        </li>
        <li>
          <strong>Security data:</strong> your IP address and a Cloudflare Turnstile check when you submit a form, used only to stop spam and abuse.
        </li>
      </ul>
      <p>We do not sell your data and do not use it for anything other than the purposes above.</p>

      <h2>Stored on your device</h2>
      <p>
        Your order tray, theme choice and whether you dismissed a notice are kept in your browser&apos;s local storage so the site works between
        visits. They never leave your device unless you place an order. We do not use advertising or analytics cookies.
      </p>

      <h2>Who processes the data for us</h2>
      <ul>
        <li>Supabase (database and staff sign-in), hosting in the Asia-Pacific region.</li>
        <li>Our website host, which serves the pages and keeps short-lived server logs.</li>
        <li>Cloudflare Turnstile, for the anti-spam check on forms.</li>
        <li>WhatsApp (Meta), when you choose to send an order or booking through WhatsApp, or opt in to offers.</li>
        <li>Google Maps, for the map in our contact section (it loads when you scroll to it, and Google may set its own cookies).</li>
      </ul>

      <h2>How long we keep it</h2>
      <p>
        Order records are kept for up to 8 years where tax and accounting law requires it. Booking details are kept for 12 months. WhatsApp opt-in
        records are kept while you are subscribed and for 12 months after you unsubscribe, as proof of consent. Security logs are kept for up to 30
        days.
      </p>

      <h2>Your rights</h2>
      <p>
        You can ask us to access, correct or erase your personal data, withdraw consent for WhatsApp offers, or nominate someone to exercise these
        rights for you. Contact us using the details below. If you are not satisfied with our response, you may complain to the Data Protection
        Board of India.
      </p>

      <h2>Security</h2>
      <p>
        Data is encrypted in transit, stored in an access-controlled database, and visible only to signed-in cafe staff who need it to handle your
        order or booking.
      </p>

      <LegalContact />
    </LegalPage>
  );
}
