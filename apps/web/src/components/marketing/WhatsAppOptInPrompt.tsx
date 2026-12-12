"use client";

import { ArrowRight, Bell, CheckCircle2, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { site } from "@shared/config/site";
import { useStoreSettings } from "@shared/components/store/StoreSettings";
import { TURNSTILE_ENABLED, TurnstileWidget, type TurnstileHandle } from "@shared/components/ui/TurnstileWidget";
import { indianMobile } from "@shared/lib/phone";
import { WhatsAppIcon, WHATSAPP_GREEN } from "@shared/components/ui/WhatsAppIcon";
import { cn } from "@shared/lib/format";
import { OPTIN_CONSENT_TEXT } from "@/lib/whatsappOptin";

const KEY_DONE = "floresta_wa_optin"; // localStorage: "subscribed"
const KEY_COOLDOWN = "floresta_wa_cooldown"; // localStorage: epoch ms
const KEY_SESSION = "floresta_wa_dismissed"; // sessionStorage

const SHOW_AFTER_MS = 35_000;
const SHOW_AT_SCROLL = 0.55;

function eligible(): boolean {
  try {
    if (localStorage.getItem(KEY_DONE) === "subscribed") return false;
    if (sessionStorage.getItem(KEY_SESSION) === "1") return false;
    const until = Number(localStorage.getItem(KEY_COOLDOWN) ?? 0);
    return !until || Date.now() > until;
  } catch {
    return false;
  }
}

/**
 * Spicy Garden's "Want updates & offers on WhatsApp?" prompt: a small card
 * bottom-right that appears once a guest shows interest (35 s on the page or
 * past half the page), never over an open dialog. Two steps: a gentle ask,
 * then name + number with the consent wording. Saved via /api/whatsapp/optin;
 * managers see the list under Admin → Contacts. "Not now" waits 7 days, × 3 days.
 */
export function WhatsAppOptInPrompt() {
  const store = useStoreSettings();
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);

  useEffect(() => {
    // Only once the database can store opt-ins (migration 0006; part of the cached storefront settings)
    if (!store.optinOnline || !eligible()) return;
    const show = () => {
      // Don't interrupt someone ordering or booking
      if (!eligible() || document.querySelector("dialog[open]")) return false;
      setVisible(true);
      return true;
    };
    const timer = window.setTimeout(() => {
      if (!show()) window.setTimeout(show, 20_000);
    }, SHOW_AFTER_MS);
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max > 0 && window.scrollY / max >= SHOW_AT_SCROLL && show()) window.removeEventListener("scroll", onScroll);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, [store.optinOnline]);

  const dismiss = (days: number) => {
    setVisible(false);
    try {
      sessionStorage.setItem(KEY_SESSION, "1");
      localStorage.setItem(KEY_COOLDOWN, String(Date.now() + days * 86_400_000));
    } catch {
      // storage unavailable: hidden for this visit
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const digits = indianMobile(phone);
    if (!digits) return setError("Please enter a valid 10-digit WhatsApp number.");
    if (TURNSTILE_ENABLED && !turnstileToken) return setError("Please complete the security check.");
    setError(null);
    setBusy(true);
    let saved = false;
    try {
      const res = await fetch("/api/whatsapp/optin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: digits, name: name.trim() || null, turnstileToken }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Couldn't save that right now. Please try again.");
      saved = true;
      setDone(true);
      try {
        localStorage.setItem(KEY_DONE, "subscribed");
        localStorage.removeItem(KEY_COOLDOWN);
      } catch {
        // fine
      }
      window.setTimeout(() => setVisible(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that right now. Please try again.");
    } finally {
      setBusy(false);
      // Turnstile tokens are single-use: get a fresh one for the next attempt
      if (!saved) turnstile.current?.reset();
    }
  };

  if (!visible) return null;

  const input =
    "w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-base text-ink placeholder:text-ink-subtle focus:border-brand focus:outline-none focus:ring-2 focus:ring-ring/30 sm:text-sm";

  return (
    <aside
      aria-label="WhatsApp offers"
      className="fixed bottom-36 right-3 z-40 w-[calc(100vw-1.5rem)] max-w-sm motion-safe:animate-sheet-up sm:bottom-6 sm:right-6"
    >
      <div className="relative rounded-2xl border border-success/30 bg-surface p-4 shadow-overlay sm:p-5">
        <button
          type="button"
          onClick={() => dismiss(3)}
          aria-label="Close"
          className="absolute right-2.5 top-2.5 flex size-8 items-center justify-center rounded-lg text-ink-subtle transition hover:bg-surface-2 hover:text-ink"
        >
          <X className="size-4" aria-hidden />
        </button>

        {done ? (
          <div className="flex flex-col items-center py-2 text-center" role="status">
            <CheckCircle2 className="mb-1.5 size-8 text-success" aria-hidden />
            <p className="text-sm font-bold text-ink">You&apos;re on the list!</p>
            <p className="mt-0.5 text-xs text-ink-muted">We&apos;ll send {site.name}&apos;s specials and offers to your WhatsApp now and then.</p>
          </div>
        ) : !expanded ? (
          <div>
            <div className="flex items-start gap-3 pr-6">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl" style={{ background: `${WHATSAPP_GREEN}22` }}>
                <WhatsAppIcon className="size-5" brand />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-ink">Want offers on WhatsApp?</h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">Chef&apos;s specials, festive offers and party-booking perks, now and then. No spam.</p>
              </div>
            </div>
            <div className="mt-3.5 flex items-center justify-end gap-2 border-t border-line pt-3">
              <button type="button" onClick={() => dismiss(7)} className="rounded-xl px-3 py-1.5 text-xs font-semibold text-ink-muted transition hover:bg-surface-2 hover:text-ink">
                Not now
              </button>
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="flex items-center gap-1.5 rounded-xl bg-success px-3.5 py-2 text-xs font-bold text-surface shadow-card transition hover:opacity-90 active:scale-95"
              >
                <Bell className="size-3.5" aria-hidden /> Yes, send me offers
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <div className="pr-6">
              <span className="text-xs font-bold uppercase tracking-wider text-success-ink">Get offers on WhatsApp</span>
              <h2 className="font-display text-base font-bold text-ink">Your WhatsApp number</h2>
            </div>
            <div className="space-y-2">
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} placeholder="Your name (optional)" aria-label="Your name (optional)" className={input} />
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                required
                placeholder="10-digit WhatsApp number"
                aria-label="WhatsApp number"
                className={input}
              />
            </div>
            <p className="text-xs leading-snug text-ink-subtle">
              {OPTIN_CONSENT_TEXT}{" "}
              <a href="/privacy" className="underline">
                Privacy policy
              </a>
            </p>
            <TurnstileWidget ref={turnstile} action="optin" onToken={setTurnstileToken} />
            {error && (
              <p role="alert" className="text-xs font-medium text-danger-ink">
                {error}
              </p>
            )}
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setExpanded(false)} className="rounded-xl px-3 py-1.5 text-xs font-semibold text-ink-muted hover:text-ink">
                Back
              </button>
              <button
                type="submit"
                disabled={busy}
                className={cn("flex items-center gap-1.5 rounded-xl bg-success px-4 py-2 text-xs font-bold text-surface shadow-card transition hover:opacity-90 disabled:opacity-60")}
              >
                {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <WhatsAppIcon className="size-3.5" />}
                I agree, subscribe <ArrowRight className="size-3.5" aria-hidden />
              </button>
            </div>
          </form>
        )}
      </div>
    </aside>
  );
}
