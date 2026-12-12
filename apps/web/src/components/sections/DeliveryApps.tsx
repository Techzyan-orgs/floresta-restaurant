import { ArrowUpRight, Bike } from "lucide-react";
import Image from "next/image";
import { site } from "@shared/config/site";

const HOSTS: Record<string, RegExp> = {
  swiggy: /^https:\/\/(www\.)?swiggy\.com\//i,
  zomato: /^https:\/\/(www\.)?zomato\.com\//i,
};

/** Only Floresta's own listing on the platform's real site (a typo never sends people elsewhere). */
const listed = site.deliveryApps.filter((a) => !!a.url && HOSTS[a.id]?.test(a.url));

/**
 * "Also available on Swiggy and Zomato": a slim highlight with a link to each listing.
 * Hidden until a listing URL is set in site.deliveryApps. Logos are the platforms'
 * official files (trademarks of their owners), used only to say where Floresta is listed.
 */
export function DeliveryApps() {
  if (!listed.length) return null;
  const names = listed.map((a) => a.name).join(" and ");

  return (
    <section aria-labelledby="delivery-apps-title" className="bg-canvas py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-6 rounded-3xl border border-line bg-surface p-6 shadow-card sm:p-8 md:flex-row">
          <div className="flex items-center gap-4 text-center md:text-left">
            <span className="hidden size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-soft-ink sm:flex">
              <Bike className="size-6" aria-hidden />
            </span>
            <div>
              <h2 id="delivery-apps-title" className="font-display text-xl font-bold text-ink sm:text-2xl">
                Also available on {names}
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Prefer your usual app? Find us there too. Prices and offers on delivery apps are set by each app and may differ from our website.
              </p>
            </div>
          </div>

          <ul className="flex shrink-0 flex-wrap items-center justify-center gap-3">
            {listed.map((a) => (
              <li key={a.id}>
                <a
                  href={a.url!}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Order Floresta on ${a.name} (opens ${a.name})`}
                  className="flex h-14 items-center gap-2 rounded-2xl border border-line px-5 shadow-card transition hover:border-brand/40 hover:shadow-raised"
                  // A white tile in both themes, so the official logos keep their own colours
                  style={{ background: "#ffffff", color: "#171717" }}
                >
                  {a.logo ? (
                    <Image src={a.logo} alt={a.name} width={110} height={32} className="h-8 w-auto" unoptimized />
                  ) : (
                    <span className="text-base font-bold">{a.name}</span>
                  )}
                  <ArrowUpRight className="size-4" style={{ color: "#737373" }} aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
