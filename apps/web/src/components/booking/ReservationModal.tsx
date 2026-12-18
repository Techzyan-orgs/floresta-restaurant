"use client";

import { Calendar, CheckCircle2, Clock, Loader2, Phone, Send, User, Users } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { site } from "@shared/config/site";
import { useStoreSettings } from "@shared/components/store/StoreSettings";
import { Modal } from "@shared/components/ui/Modal";
import { TURNSTILE_ENABLED, TurnstileWidget, type TurnstileHandle } from "@shared/components/ui/TurnstileWidget";
import { WhatsAppIcon } from "@shared/components/ui/WhatsAppIcon";
import { addDays, BOOKING_MAX_DAYS, bookingOutsideHours, validateBookingWhen } from "@/lib/booking";
import { indianMobile } from "@shared/lib/phone";

const field =
  "w-full rounded-xl border border-line-strong bg-surface py-2.5 pl-9 pr-3 text-base text-ink sm:text-sm placeholder:text-ink-subtle focus:border-brand focus:outline-none focus:ring-2 focus:ring-ring/30";

const OCCASIONS = [
  "Table reservation",
  ...site.occasions.map((o) => o.title),
  "Other celebration",
];

/** Today's date in India ("YYYY-MM-DD"), for the date picker's minimum */
const todayIST = () => new Intl.DateTimeFormat("en-CA", { timeZone: site.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/**
 * Table & celebration booking: centred modal mirroring Spicy Garden's
 * ReservationModal (DESIGN_SYSTEM §2.3). Requests are saved to the admin portal
 * (Admin → Bookings) through /api/reservations. Until the database has
 * migration 0010, it falls back to sending the request on WhatsApp.
 */
export function ReservationModal({
  open,
  occasion,
  preset = null,
  onOccasionChange,
  onClose,
}: {
  open: boolean;
  occasion: string;
  /** A date to fill in (e.g. a day tapped on the Christmas calendar); a new object each time */
  preset?: { date: string } | null;
  onOccasionChange: (o: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [guests, setGuests] = useState("2");
  const [date, setDate] = useState(preset?.date ?? "");
  // Fill in a newly requested date (adjusting state during render, not in an effect)
  const [seenPreset, setSeenPreset] = useState(preset);
  if (preset !== seenPreset) {
    setSeenPreset(preset);
    if (preset) setDate(preset.date);
  }
  const [time, setTime] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  // "saved" = in the admin portal (with its reference); "whatsapp" = fallback message opened
  const [sent, setSent] = useState<{ kind: "saved"; ref: string } | { kind: "whatsapp" } | null>(null);
  const store = useStoreSettings();
  // Bookings are saved online when the database has migration 0010 (cached storefront settings)
  const [paused, setPaused] = useState(false);
  const online = store.bookingsOnline && !paused;
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);

  const occasionOptions = OCCASIONS.includes(occasion) ? OCCASIONS : [occasion, ...OCCASIONS];

  const closeAll = () => {
    setSent(null);
    setError(null);
    onClose();
  };

  const sendOnWhatsApp = (digits: string) => {
    const message = [
      `Hi ${site.name}! I'd like to book a table.`,
      `Occasion: ${occasion}`,
      `Guests: ${guests}`,
      `Date: ${date}  Time: ${time}`,
      `Name: ${name.trim()}`,
      `Phone: ${digits}`,
      ...(notes.trim() ? [`Notes: ${notes.trim()}`] : []),
    ].join("\n");
    const url = `https://wa.me/${site.contact.whatsappE164}?text=${encodeURIComponent(message)}`;
    // A blocked pop-up returns null: open WhatsApp in this tab instead
    if (!window.open(url, "_blank", "noopener,noreferrer")) window.location.href = url;
    setSent({ kind: "whatsapp" });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const digits = indianMobile(phone);
    if (name.trim().length < 2) return setError("Please enter your name.");
    if (!digits) return setError("Please enter a valid 10-digit mobile number.");
    const g = Number(guests);
    if (!Number.isInteger(g) || g < 1 || g > 60) return setError("Guests must be between 1 and 60. For bigger groups, please call us.");
    const when = validateBookingWhen(date, time, new Date(), site.timezone) ?? bookingOutsideHours(date, time, store.hours, store.closure);
    if (when) return setError(when);
    setError(null);
    if (!online) return sendOnWhatsApp(digits);
    if (TURNSTILE_ENABLED && !turnstileToken) return setError("Please complete the security check above the button.");

    setSubmitting(true);
    let saved = false;
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), phone: digits, guests: g, date, time, occasion, notes: notes.trim() || null, turnstileToken }),
      });
      const data = (await res.json().catch(() => ({}))) as { bookingRef?: string; error?: string; code?: string };
      if (res.ok && data.bookingRef) {
        saved = true;
        setSent({ kind: "saved", ref: data.bookingRef });
        setName("");
        setPhone("");
        setNotes("");
        setDate("");
        setTime("");
      } else if (data.code === "UNAVAILABLE" || data.code === "NOT_BACKEND") {
        setPaused(true);
        setError("Online booking isn't available right now. Tap the button again to send it on WhatsApp instead.");
      } else {
        setError(data.error ?? "Couldn't send your booking. Please try again.");
      }
    } catch {
      setError("Couldn't reach us. Check your connection and try again.");
    } finally {
      setSubmitting(false);
      // Turnstile tokens are single-use: get a fresh one for the next attempt
      if (!saved) turnstile.current?.reset();
    }
  };

  // Only while open: the clock must not be read while the page is prerendered
  const today = open ? todayIST() : "";

  return (
    <Modal open={open} onClose={closeAll} labelledBy="booking-title">
      {sent ? (
        <div className="flex flex-col items-center py-6 text-center">
          <div className="mb-3 flex size-14 items-center justify-center rounded-full bg-success-soft text-success">
            <CheckCircle2 className="size-8" aria-hidden />
          </div>
          <h3 id="booking-title" className="text-h3 text-ink">
            {sent.kind === "saved" ? "Booking request received" : "Booking request ready"}
          </h3>
          {sent.kind === "saved" ? (
            <>
              <p className="mt-2 rounded-xl bg-surface-2 px-3 py-1.5 text-sm font-bold tabular-nums text-ink">Reference: {sent.ref}</p>
              <p className="mt-2 max-w-sm text-sm text-ink-muted">
                We&apos;ll call or WhatsApp you shortly to confirm your table under the canopy.
              </p>
            </>
          ) : (
            <p className="mt-2 max-w-sm text-sm text-ink-muted">
              Send the WhatsApp message we opened, and we&apos;ll confirm your table under the canopy.
            </p>
          )}
          <button type="button" onClick={closeAll} className="mt-5 rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover">
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="shrink-0 border-b border-line pb-3 pr-10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand-soft-ink">
              <Calendar className="size-3.5" aria-hidden /> Reserve under the canopy
            </span>
            <h3 id="booking-title" className="mt-1.5 text-h3 text-ink">
              Book a table or celebration
            </h3>
            <p className="text-sm text-ink-muted">Tell us when you&apos;re coming. We&apos;ll call or WhatsApp you to confirm.</p>
          </div>

          {error && (
            <p role="alert" className="mt-2 rounded-xl border border-danger/30 bg-danger-soft p-2.5 text-sm text-danger-ink">
              {error}
            </p>
          )}

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto py-3 pr-1">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="booking-name" className="mb-1 block text-xs font-semibold text-ink-muted">
                  Your name <span className="text-danger">*</span>
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
                  <input id="booking-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} placeholder="e.g. Rahul Sharma" className={field} />
                </div>
              </div>
              <div>
                <label htmlFor="booking-phone" className="mb-1 block text-xs font-semibold text-ink-muted">
                  Mobile number <span className="text-danger">*</span>
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
                  <input id="booking-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="e.g. 9876543210" className={field} />
                </div>
              </div>
              <div>
                <label htmlFor="booking-occasion" className="mb-1 block text-xs font-semibold text-ink-muted">
                  Occasion
                </label>
                <select
                  id="booking-occasion"
                  value={occasion}
                  onChange={(e) => onOccasionChange(e.target.value)}
                  className="w-full rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-base text-ink sm:text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-ring/30"
                >
                  {occasionOptions.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="booking-guests" className="mb-1 block text-xs font-semibold text-ink-muted">
                  Guests
                </label>
                <div className="relative">
                  <Users className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
                  <input id="booking-guests" type="number" min={1} max={60} value={guests} onChange={(e) => setGuests(e.target.value)} className={field} />
                </div>
              </div>
              <div>
                <label htmlFor="booking-date" className="mb-1 block text-xs font-semibold text-ink-muted">
                  Date <span className="text-danger">*</span>
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
                  <input id="booking-date" type="date" min={open ? today : undefined} max={open ? addDays(today, BOOKING_MAX_DAYS) : undefined} value={date} onChange={(e) => setDate(e.target.value)} className={field} />
                </div>
              </div>
              <div>
                <label htmlFor="booking-time" className="mb-1 block text-xs font-semibold text-ink-muted">
                  Time <span className="text-danger">*</span>
                </label>
                <div className="relative">
                  <Clock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
                  <input id="booking-time" type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} className={field} />
                </div>
              </div>
            </div>
            <div>
              <label htmlFor="booking-notes" className="mb-1 block text-xs font-semibold text-ink-muted">
                Special requests (optional)
              </label>
              <textarea
                id="booking-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={500}
                rows={3}
                placeholder="E.g., cake-cutting arrangement, a corner under the vines, decoration theme…"
                className="w-full rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-base text-ink sm:text-sm placeholder:text-ink-subtle focus:border-brand focus:outline-none focus:ring-2 focus:ring-ring/30"
              />
            </div>
          </div>

          {/* Rendered only while the dialog is open: Turnstile can't run inside a hidden dialog */}
          {online && open && <TurnstileWidget ref={turnstile} action="booking" onToken={setTurnstileToken} />}
          <p className="pt-2 text-center text-[11px] text-ink-subtle">
            We use your name and number only to confirm this booking. See our{" "}
            <a href="/privacy" className="underline">
              privacy policy
            </a>
            .
          </p>
          <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-line pt-3 sm:flex-row sm:justify-end">
            <button type="button" onClick={closeAll} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-ink-muted hover:bg-surface-2">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center justify-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-card hover:bg-brand-hover disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : online ? (
                <Send className="size-4" aria-hidden />
              ) : (
                <WhatsAppIcon className="size-4" />
              )}
              {online ? "Request booking" : "Send booking on WhatsApp"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
