import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { site } from "@shared/config/site";
import { Logo } from "@shared/components/ui/Logo";

const LINKS = [
  { href: "/privacy", label: "Privacy policy" },
  { href: "/terms", label: "Terms of use" },
  { href: "/refund-policy", label: "Cancellation & refunds" },
];

const updated = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** Shared frame for /privacy, /terms and /refund-policy: plain, readable, printable. */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link href="/" aria-label={`${site.name} home`}>
            <Logo />
          </Link>
          <Link href="/" className="flex items-center gap-1.5 text-sm font-semibold text-brand-text hover:underline">
            <ArrowLeft className="size-4" aria-hidden /> Back to the website
          </Link>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-ink-subtle">Last updated {updated.format(new Date(`${site.legal.policiesUpdated}T00:00:00Z`))}</p>
        <div className="legal-prose mt-8 space-y-4 text-[15px] leading-relaxed text-ink-muted [&_a]:font-semibold [&_a]:text-brand-text [&_a]:underline [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-ink [&_ul]:space-y-1.5">
          {children}
        </div>
        <nav aria-label="Policies" className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-6 text-sm">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="font-semibold text-brand-text hover:underline">
              {l.label}
            </Link>
          ))}
        </nav>
      </main>
    </div>
  );
}

/** Contact block used at the end of every policy */
export function LegalContact() {
  const { legal, contact } = site;
  return (
    <>
      <h2>Contact and grievances</h2>
      <p>
        {legal.businessName}, {contact.addressLines.join(", ")}.
      </p>
      <p>
        Grievance officer: <strong>{legal.grievanceOfficer}</strong>, <a href={`mailto:${legal.grievanceEmail}`}>{legal.grievanceEmail}</a>, phone{" "}
        <a href={`tel:${contact.phoneE164}`}>{contact.phoneDisplay}</a>. We acknowledge complaints within 48 hours and aim to resolve them within 30
        days.
      </p>
      <p>FSSAI licence no. {legal.fssaiLicence}.</p>
    </>
  );
}
