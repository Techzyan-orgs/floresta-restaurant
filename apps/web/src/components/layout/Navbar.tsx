"use client";

import { ArrowUpRight, Calendar, Menu as MenuIcon, Phone, ShoppingBag, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { site } from "@shared/config/site";
import { useBooking } from "@/components/booking/bookingContext";
import { useCart } from "@/components/cart/CartProvider";
import { FacebookIcon } from "@/components/ui/FacebookIcon";
import { InstagramIcon } from "@/components/ui/InstagramIcon";
import { Logo } from "@shared/components/ui/Logo";
import { ClosureBanner } from "./ClosureBanner";
import { StatusPill } from "@/components/ui/StatusPill";
import { ThemeToggle } from "@shared/components/ui/ThemeToggle";
import { CART_TARGET_ID } from "@/lib/flyLeaf";
import { cn } from "@shared/lib/format";

/** Same links as Spicy Garden's Navbar */
const navLinks = [
  { label: "Menu", href: "/#menu" },
  { label: "Specials", href: "/#specialties" },
  { label: "Celebrations", href: "/#occasions" },
  { label: "Gallery", href: "/#gallery" },
  { label: "Contact", href: "/#location" },
];

const socialLinks = [
  { label: "Instagram", href: site.contact.instagramUrl, Icon: InstagramIcon, hover: "hover:bg-[#E1306C] hover:text-white" },
  { label: "Facebook", href: site.contact.facebookUrl, Icon: FacebookIcon, hover: "hover:bg-[#1877F2] hover:text-white" },
];

const mobileLinks = [
  { label: "Home", href: "/#hero" },
  { label: "Menu", href: "/#menu" },
  { label: "Chef's specials", href: "/#specialties" },
  { label: "Party celebrations", href: "/#occasions" },
  { label: "Gallery", href: "/#gallery" },
  { label: "Reviews", href: "/#reviews" },
  { label: "Location & hours", href: "/#location" },
];

function subscribeScroll(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
}

/** Mirrors Spicy Garden's Navbar (DESIGN_SYSTEM §2.3). */
export function Navbar() {
  const scrolled = useSyncExternalStore(subscribeScroll, () => window.scrollY > 20, () => false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { totalItems, open: openCart, addPulse } = useCart();
  const { openBooking } = useBooking();

  // Lock scroll + close on Escape while the mobile drawer is open (as Spicy Garden does)
  useEffect(() => {
    if (!mobileOpen) return;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobileOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  return (
    <>
      {mobileOpen && (
        <div aria-hidden onClick={() => setMobileOpen(false)} className="fixed inset-0 z-40 cursor-pointer bg-black/60 backdrop-blur-xs lg:hidden" />
      )}

      <header
        className={cn(
          "fixed inset-x-0 top-0 z-50 w-full transition-all duration-300",
          scrolled ? "border-b border-line/70 bg-canvas/95 shadow-card backdrop-blur-md" : "border-b border-transparent bg-canvas/80 backdrop-blur-sm"
        )}
      >
        {/* Holiday / maintenance notice (Spicy Garden's ClosureNoticeBanner) */}
        <ClosureBanner />
        <div className={cn("mx-auto w-full max-w-7xl px-3 transition-all duration-300 sm:px-6 lg:px-8", scrolled ? "py-2.5" : "py-3 sm:py-3.5")}>
          <div className="flex w-full min-w-0 items-center justify-between gap-2 sm:gap-4 lg:gap-3 xl:gap-4">
            {/* Brand */}
            <Link href="/#hero" aria-label={site.name} className="min-w-0 shrink rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Logo />
            </Link>

            {/* Desktop live status (not at lg, where the links need the room; the hero shows it too) */}
            <div className="hidden md:block lg:hidden xl:block">
              <StatusPill />
            </div>

            {/* Desktop links */}
            <nav aria-label="Main navigation" className="hidden shrink-0 items-center gap-1 lg:flex xl:gap-3">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="whitespace-nowrap rounded-lg px-2 py-1.5 text-sm font-medium text-ink-muted transition hover:bg-surface-2 hover:text-brand-text xl:px-3"
                >
                  {link.label}
                </Link>
              ))}
              <a
                href={site.guestHouse.url}
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-sm font-medium text-ink-muted transition hover:bg-surface-2 hover:text-brand-text xl:px-3"
              >
                Guest House <ArrowUpRight className="size-3.5" aria-hidden />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </nav>

            {/* Right cluster: social, cart, Book Table, theme, mobile menu */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5 lg:gap-1.5 xl:gap-2.5">
              <div className="hidden items-center gap-0.5 md:flex">
                {socialLinks.map(({ label, href, Icon, hover }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${site.name} on ${label}`}
                    className={cn("flex size-8 items-center justify-center rounded-lg text-ink-muted transition", hover)}
                  >
                    <Icon className="size-[18px]" />
                  </a>
                ))}
              </div>
              <button
                id={CART_TARGET_ID}
                type="button"
                onClick={openCart}
                aria-label={`View order tray, ${totalItems} ${totalItems === 1 ? "item" : "items"}`}
                className="relative flex size-11 cursor-pointer items-center justify-center rounded-xl text-ink-muted transition hover:bg-surface-2 hover:text-brand-text active:scale-95"
              >
                <ShoppingBag className="size-5" aria-hidden />
                {totalItems > 0 && (
                  <span
                    key={addPulse}
                    className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-black tabular-nums text-on-accent motion-safe:animate-bump"
                  >
                    {totalItems}
                  </span>
                )}
              </button>

              <div className="hidden sm:block">
                <button
                  type="button"
                  onClick={() => openBooking()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-on-brand shadow-card transition hover:bg-brand-hover active:scale-95"
                >
                  <Calendar className="size-4" aria-hidden /> Book table
                </button>
              </div>

              <ThemeToggle />

              <div className="lg:hidden">
                <button
                  type="button"
                  onClick={() => setMobileOpen((v) => !v)}
                  aria-label="Toggle navigation menu"
                  aria-expanded={mobileOpen}
                  className="flex size-11 items-center justify-center rounded-xl border border-line text-ink-muted transition hover:bg-surface-2"
                >
                  {mobileOpen ? <X className="size-6" aria-hidden /> : <MenuIcon className="size-6" aria-hidden />}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile dropdown drawer (Spicy Garden pattern) */}
        {mobileOpen && (
          <div className="relative z-20 max-h-[calc(100dvh-4.5rem)] space-y-3 overflow-y-auto border-b border-line bg-canvas px-4 pb-6 pt-3 shadow-overlay lg:hidden">
            <div className="rounded-lg border border-line bg-surface px-2 py-1.5">
              <StatusPill plain />
            </div>
            <nav aria-label="Sections" className="grid grid-cols-1 gap-1">
              {mobileLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink transition hover:bg-surface-2 hover:text-brand-text"
                >
                  {link.label}
                </Link>
              ))}
              <a
                href={site.guestHouse.url}
                target="_blank"
                rel="noopener"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-1 rounded-lg px-3 py-2.5 text-sm font-medium text-ink transition hover:bg-surface-2 hover:text-brand-text"
              >
                Visit our Guest House <ArrowUpRight className="size-4" aria-hidden />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </nav>
            <div className="flex items-center gap-2 border-t border-line pt-3">
              <span className="text-xs font-semibold text-ink-muted">Follow us</span>
              {socialLinks.map(({ label, href, Icon, hover }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${site.name} on ${label}`}
                  className={cn("flex size-10 items-center justify-center rounded-xl border border-line text-ink-muted transition", hover)}
                >
                  <Icon className="size-5" />
                </a>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-line pt-2">
              <a
                href={`tel:${site.contact.phoneE164}`}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-surface-2 px-3 py-2.5 text-sm font-semibold text-ink"
              >
                <Phone className="size-4 text-brand-text" aria-hidden /> Call cafe
              </a>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  openBooking();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-brand px-3 py-2.5 text-sm font-semibold text-on-brand shadow-card"
              >
                <Calendar className="size-4" aria-hidden /> Book table
              </button>
            </div>
          </div>
        )}
      </header>
    </>
  );
}
