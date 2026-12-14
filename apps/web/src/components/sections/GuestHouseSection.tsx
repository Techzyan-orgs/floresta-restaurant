import { ArrowUpRight, BedDouble, Clock, MapPin, Snowflake, Wifi } from "lucide-react";
import Image from "next/image";
import { site } from "@shared/config/site";

const facts = [
  { Icon: Snowflake, text: "AC rooms with private bathrooms" },
  { Icon: Wifi, text: "Smart TV and Wi-Fi in every room" },
  { Icon: Clock, text: "Check-in 12:00 pm, check-out 11:00 am" },
  { Icon: MapPin, text: "Near Dum Dum Airport and Bidhannagar station" },
];

/**
 * "Visit our Guest House": Floresta's rooms upstairs in the same building, with a link
 * to the guest house's own website (site.guestHouse.url, opens in a new tab).
 */
export function GuestHouseSection() {
  const { guestHouse } = site;
  const [main, ...more] = guestHouse.photos;

  return (
    <section id="guest-house" aria-labelledby="guest-house-title" className="scroll-mt-20 border-t border-line/60 bg-canvas py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 overflow-hidden rounded-3xl border border-line bg-surface p-6 shadow-card sm:p-10 lg:grid-cols-12 lg:p-12">
          <div className="space-y-5 lg:col-span-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-bold uppercase tracking-widest text-brand-soft-ink">
              <BedDouble className="size-3.5" aria-hidden /> Stay with us
            </span>
            <h2 id="guest-house-title" className="font-display text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-4xl">
              Visit our Guest House
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-ink-muted sm:text-base">
              {guestHouse.name} is in the same building as the restaurant: calm, air-conditioned rooms for couples, families and business trips.
              Have dinner here, and you&apos;re back in your room in a minute.
            </p>
            <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {facts.map(({ Icon, text }) => (
                <li key={text} className="flex items-start gap-2 text-sm text-ink">
                  <Icon className="mt-0.5 size-4 shrink-0 text-brand-text" aria-hidden />
                  {text}
                </li>
              ))}
            </ul>
            <a
              href={guestHouse.url}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-3 text-sm font-bold text-on-brand shadow-raised transition hover:bg-brand-hover active:scale-95"
            >
              Visit the Guest House website <ArrowUpRight className="size-4" aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </div>

          {/* Real photos of the rooms and reception */}
          <a
            href={guestHouse.url}
            target="_blank"
            rel="noopener"
            tabIndex={-1}
            aria-hidden
            className="group grid h-64 grid-cols-3 grid-rows-2 gap-3 sm:h-80 lg:col-span-6 lg:h-96"
          >
            <span className="relative col-span-2 row-span-2 overflow-hidden rounded-2xl">
              <Image src={main.src} alt={main.alt} fill sizes="(min-width: 1024px) 400px, 62vw" className="object-cover transition duration-700 motion-safe:group-hover:scale-105" />
            </span>
            {more.map((p) => (
              <span key={p.src} className="relative overflow-hidden rounded-2xl">
                <Image src={p.src} alt={p.alt} fill sizes="(min-width: 1024px) 200px, 30vw" className="object-cover transition duration-700 motion-safe:group-hover:scale-105" />
              </span>
            ))}
          </a>
        </div>
      </div>
    </section>
  );
}
