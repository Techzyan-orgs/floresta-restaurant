"use client";

import {
  AlertCircle,
  Bike,
  CheckCircle2,
  Copy,
  QrCode,
  FileText,
  Hash,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  User,
  UtensilsCrossed,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { site } from "@shared/config/site";
import type { MenuItem } from "@/data/menu/types";
import { computeStatus, useStoreSettings } from "@shared/components/store/StoreSettings";
import { DietMark } from "@shared/components/ui/DietMark";
import { Modal } from "@shared/components/ui/Modal";
import { TURNSTILE_ENABLED, TurnstileWidget, type TurnstileHandle } from "@shared/components/ui/TurnstileWidget";
import { cn, formatINR } from "@shared/lib/format";
import { dishPercentOff, estimateAutoDiscount, estimateCouponDiscount, priceAfter, webGstIncluded, webGstOn, type CouponOffer } from "@/lib/couponEstimate";
import { NAME_MAX, NOTES_MAX, STREET_MAX, validateOrderInput, type OrderType } from "@/lib/orderInput";
import { suggestPairings } from "@/lib/pairings";
import { UpiQr } from "@shared/components/ui/UpiQr";
import { upiPayLink } from "@shared/lib/upi";
import { indianMobile } from "@shared/lib/phone";
import { useMinuteClock } from "@/lib/useMinuteClock";
import { useCart } from "./CartProvider";

type PaymentMode = "cash" | "upi";

const SERVICE_TYPES: { value: OrderType; label: string; icon: typeof Bike }[] = [
  { value: "delivery", label: "Home delivery", icon: Bike },
  { value: "takeaway", label: "Takeaway", icon: ShoppingBag },
  { value: "dine-in", label: "Dine-in", icon: UtensilsCrossed },
];

const field =
  "w-full rounded-xl border border-line-strong bg-surface py-2 pl-9 pr-3 text-base text-ink sm:text-sm placeholder:text-ink-subtle focus:border-brand focus:outline-none focus:ring-2 focus:ring-ring/30";

type Sent =
  | { mode: "online"; ref: string; total: number; discount: number; count: number; upiLink: string | null; replay: boolean }
  | { mode: "whatsapp"; total: number; count: number; url: string };

const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`;

/**
 * Order tray — a CENTRED modal, mirroring Spicy Garden's OrderModal
 * (DESIGN_SYSTEM §0.0, §2.3): header, item cards with steppers, "add more",
 * complements, service type, name/phone, address, notes, payment, pinned total.
 * With the shared database connected, "Place Order" goes to /api/orders and the
 * database prices it (ADR-001 §4.6); without it, the order is sent on WhatsApp.
 */
export function OrderModal({ menu, offer = null }: { menu: MenuItem[]; offer?: CouponOffer | null }) {
  const { lines, totalItems, subtotal, isOpen, close, setQuantity, clear, add, removedNotice, dismissRemovedNotice } = useCart();
  const store = useStoreSettings();
  const minute = useMinuteClock();
  const status = minute === null ? null : computeStatus(store, new Date(minute * 60_000));
  const closedNow = status?.state === "closed";
  const serviceTypes = SERVICE_TYPES.filter(
    (t) =>
      (t.value === "delivery" && store.acceptsDelivery) ||
      (t.value === "takeaway" && store.acceptsTakeaway) ||
      (t.value === "dine-in" && store.acceptsDineIn)
  );
  const [orderTypeChoice, setOrderType] = useState<OrderType>("delivery");
  const orderType = serviceTypes.some((t) => t.value === orderTypeChoice) ? orderTypeChoice : (serviceTypes[0]?.value ?? "takeaway");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [pincode, setPincode] = useState("");
  // "Use my current location": browser position -> street address (/api/locate)
  const [locating, setLocating] = useState(false);
  const [locateMsg, setLocateMsg] = useState<{ ok: boolean; text: string } | null>(null);
  function locateMe() {
    if (!("geolocation" in navigator)) return setLocateMsg({ ok: false, text: "Your browser can't share its location. Please type your address." });
    setLocating(true);
    setLocateMsg(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch("/api/locate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          });
          const data = (await res.json().catch(() => ({}))) as { address?: string; pincode?: string; error?: string };
          if (!res.ok || !data.address) throw new Error(data.error || "Couldn't look up your address. Please type it.");
          setAddress(data.address.slice(0, STREET_MAX));
          if (data.pincode) setPincode(data.pincode);
          setLocateMsg({ ok: true, text: "Filled from your location. Please add your flat / house number and check it." });
        } catch (err) {
          setLocateMsg({ ok: false, text: err instanceof Error ? err.message : "Couldn't look up your address. Please type it." });
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        setLocateMsg({
          ok: false,
          text: err.code === err.PERMISSION_DENIED ? "Location permission was blocked. Allow it in your browser, or type your address." : "Couldn't get your location. Please type your address.",
        });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  }
  const [notes, setNotes] = useState("");
  const [coupon, setCoupon] = useState("");
  const [payment, setPayment] = useState<PaymentMode>("cash");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  // Online ordering paused by the server (e.g. the bot check isn't configured): send on WhatsApp instead
  const [forceWhatsApp, setForceWhatsApp] = useState(false);
  const online = store.onlineOrdering && !forceWhatsApp;
  // One key per distinct order: a retried or double-clicked submit of the SAME order can't create a
  // duplicate, and a changed tray/address/coupon always gets a new key (never a replay of the old order)
  const attempt = useRef<{ key: string; fingerprint: string } | null>(null);
  // Estimate of the typed coupon (null = not recognised / not running now: shown "before coupon").
  // GST is charged on the bill after the coupon, each half rounded to the paisa, as the database does.
  const couponDiscount = online && coupon && minute !== null ? estimateCouponDiscount(offer, coupon, subtotal, minute * 60_000) : null;
  // No coupon typed: the running offer without a code applies by itself (api.place_order_v1, 0022)
  const offerDiscount = !coupon.trim() && minute !== null ? estimateAutoDiscount(offer, subtotal, minute * 60_000) : null;
  const afterCoupon = subtotal - (couponDiscount ?? offerDiscount ?? 0);
  const dishPct = minute === null ? null : dishPercentOff(offer, minute * 60_000);
  // Prices that include GST (migration 0023): the GST is shown inside the total, never added
  const webGst = store.webGstInclusive ? webGstIncluded(afterCoupon) : webGstOn(afterCoupon);
  const payable = online && store.webGst && !store.webGstInclusive ? afterCoupon + webGst : afterCoupon;
  const belowMinimum = online && store.minOrder > 0 && subtotal < store.minOrder;

  // "Complete your feast": dishes that go with what's in the tray (src/lib/pairings.ts)
  const complements = useMemo(() => suggestPairings(lines, menu), [menu, lines]);

  const closeAll = () => {
    close();
    setSent(null);
    setError(null);
  };

  const addMoreDishes = () => {
    close();
    document.getElementById("menu")?.scrollIntoView();
  };

  const whatsappUrl = (digits: string, fullAddress: string | null) => {
    const typeLabel = SERVICE_TYPES.find((t) => t.value === orderType)!.label;
    const message = [
      `Hi ${site.name}! I'd like to place an order.`,
      "",
      ...lines.map((l) => `• ${l.quantity} × ${l.name}${l.variantLabel ? ` (${l.variantLabel})` : ""} — ${formatINR(l.unitPrice * l.quantity)}`),
      "",
      ...(offerDiscount ? [`Offer: −${formatINR(offerDiscount)}`] : []),
      `Estimated total: ${formatINR(afterCoupon)}`,
      `Service: ${typeLabel}`,
      `Name: ${name.trim()}`,
      `Phone: ${digits}`,
      ...(fullAddress ? [`Address: ${fullAddress}`] : []),
      ...(notes.trim() ? [`Notes: ${notes.trim()}`] : []),
      ...(coupon.trim() ? [`Coupon: ${coupon.trim().toUpperCase()}`] : []),
      `Payment: ${payment === "upi" ? "UPI" : orderType === "delivery" ? "Pay on delivery" : "Pay at counter"}`,
    ].join("\n");
    return `https://wa.me/${site.contact.whatsappE164}?text=${encodeURIComponent(message)}`;
  };

  const openWhatsApp = (url: string) => {
    // A blocked pop-up returns null: open WhatsApp in this tab instead
    const win = window.open(url, "_blank", "noopener,noreferrer");
    if (!win) window.location.assign(url);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (closedNow) return setError(`We're closed right now${status?.detail ? ` (${status.detail})` : ""}. Please order during opening hours.`);
    const digits = indianMobile(phone);
    const check = validateOrderInput(
      {
        name,
        phone: digits,
        orderType,
        address,
        pincode,
        lines: lines.map((l) => ({ itemId: l.itemId, variantId: l.variantId ?? null, quantity: l.quantity })),
        paymentMode: payment,
        coupon: online ? coupon : "",
        notes,
      },
      site.ordering.deliveryPincodes
    );
    if (!check.ok) return setError(check.error);
    if (belowMinimum) return setError(`The minimum order is ${formatINR(store.minOrder)}.`);
    setError(null);

    if (!online) {
      const url = whatsappUrl(digits!, check.value.address);
      openWhatsApp(url);
      // The tray stays until the guest confirms they pressed Send in WhatsApp
      setSent({ mode: "whatsapp", total: subtotal, count: totalItems, url });
      return;
    }

    if (TURNSTILE_ENABLED && !turnstileToken) return setError("Please complete the security check above the button.");

    const order = {
      customer: { name: check.value.name, phone: digits },
      orderType,
      deliveryAddress: orderType === "delivery" ? address.trim() : null,
      deliveryPincode: orderType === "delivery" ? pincode.replace(/\D/g, "") : null,
      notes: check.value.notes,
      paymentMode: payment,
      couponCode: check.value.coupon,
      lines: check.value.lines,
    };
    const fingerprint = JSON.stringify(order);
    if (attempt.current?.fingerprint !== fingerprint) attempt.current = { key: newKey(), fingerprint };

    setSubmitting(true);
    let placed = false;
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...order, idempotencyKey: attempt.current.key, turnstileToken }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        order?: { ref: string; total: number; discount: number; replay?: boolean };
      };
      if (!res.ok || !data.order) {
        if (data.code === "UNAVAILABLE") {
          setForceWhatsApp(true);
          setError("Online ordering is paused right now. Tap the button again to send this order on WhatsApp.");
        } else {
          setError(data.error ?? "We couldn't place your order. Please try again.");
        }
        return;
      }
      placed = true;
      const upiLink =
        payment === "upi" && store.upiVpa
          ? upiPayLink({ vpa: store.upiVpa, payee: site.name, amount: data.order.total, note: `Order ${data.order.ref}` })
          : null;
      setSent({
        mode: "online",
        ref: data.order.ref,
        total: data.order.total,
        discount: data.order.discount,
        count: totalItems,
        upiLink,
        replay: !!data.order.replay,
      });
      attempt.current = null;
      clear();
    } catch {
      setError("Network problem. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
      // Turnstile tokens are single-use: get a fresh one for the next attempt
      if (!placed) turnstile.current?.reset();
    }
  };

  return (
    <Modal open={isOpen} onClose={closeAll} labelledBy="order-tray-title">
      {sent ? (
        sent.mode === "online" ? (
          <OnlineSuccess sent={sent} upiVpa={store.upiVpa} onDone={closeAll} />
        ) : (
          /* WhatsApp hand-off: the tray is cleared only once the guest says they sent it */
          <div className="flex flex-col items-center overflow-y-auto py-4 text-center">
            <div className="mb-3 flex size-14 items-center justify-center rounded-full bg-success-soft text-success">
              <CheckCircle2 className="size-8" aria-hidden />
            </div>
            <h3 id="order-tray-title" className="text-h3 text-ink">
              Send your order on WhatsApp
            </h3>
            <p className="mt-2 max-w-sm text-sm text-ink-muted">
              We&apos;ve opened WhatsApp with your {sent.count} {sent.count === 1 ? "item" : "items"} (estimated {formatINR(sent.total)}).
              Press <strong className="text-ink">Send</strong> there, and we&apos;ll confirm your order and final total.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  clear();
                  closeAll();
                }}
                className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-card transition hover:bg-brand-hover"
              >
                I&apos;ve sent it
              </button>
              <button
                type="button"
                onClick={() => openWhatsApp(sent.url)}
                className="rounded-xl border border-line-strong px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-surface-2"
              >
                Open WhatsApp again
              </button>
              <button type="button" onClick={() => setSent(null)} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-ink-muted hover:bg-surface-2">
                Back to my tray
              </button>
            </div>
          </div>
        )
      ) : lines.length === 0 ? (
        /* Empty tray */
        <div className="flex flex-col items-center justify-center space-y-4 px-4 py-12 text-center">
          <div className="flex size-16 items-center justify-center rounded-3xl bg-honey-chip text-honey-chip-ink shadow-inner">
            <UtensilsCrossed className="size-8" aria-hidden />
          </div>
          <div className="max-w-xs space-y-1">
            <h3 id="order-tray-title" className="text-h4 text-ink">
              Your order tray is empty
            </h3>
            <p className="text-sm text-ink-muted">Pick a few favourites from the menu and they&apos;ll appear here.</p>
            {removedNotice && <p className="pt-2 text-xs text-warning-ink">{removedNotice}</p>}
          </div>
          <button
            type="button"
            onClick={addMoreDishes}
            className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-card transition hover:bg-brand-hover"
          >
            Browse the menu
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col overflow-hidden" noValidate>
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-line pb-2.5 pr-10">
            <div className="flex items-center gap-2.5">
              <div className="leaf-shape flex size-9 items-center justify-center bg-brand-soft text-brand-soft-ink">
                <ShoppingBag className="size-4" aria-hidden />
              </div>
              <div>
                <h3 id="order-tray-title" className="font-display text-lg font-semibold leading-tight text-ink">
                  Your order tray
                </h3>
                <p className="text-xs font-medium text-ink-subtle">
                  {totalItems} {totalItems === 1 ? "item" : "items"} selected
                </p>
              </div>
            </div>
            {lines.length > 1 && (
              <button type="button" onClick={clear} className="flex items-center gap-1 text-xs font-medium text-ink-subtle transition hover:text-danger">
                <Trash2 className="size-3.5" aria-hidden /> Clear all
              </button>
            )}
          </div>

          {removedNotice && (
            <div role="status" className="mt-2 flex shrink-0 items-start gap-2 rounded-xl border border-warning/30 bg-warning-soft p-2.5 text-sm text-warning-ink">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span className="flex-1">{removedNotice}</span>
              <button type="button" onClick={dismissRemovedNotice} aria-label="Dismiss" className="rounded p-0.5 hover:bg-black/5">
                <X className="size-3.5" aria-hidden />
              </button>
            </div>
          )}

          {closedNow && (
            <div role="status" className="mt-2 flex shrink-0 items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft p-2.5 text-sm text-danger-ink">
              <AlertCircle className="size-4 shrink-0" aria-hidden /> We&apos;re closed right now{status?.detail ? ` · ${status.detail}` : ""}. You can keep
              your tray and order once we open.
            </div>
          )}

          {error && (
            <div role="alert" className="mt-2 flex shrink-0 items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft p-2.5 text-sm text-danger-ink">
              <AlertCircle className="size-4 shrink-0" aria-hidden /> {error}
            </div>
          )}

          {/* Scrollable body */}
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto py-2.5 pr-1">
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1 text-xs font-semibold text-ink-subtle">
                <span>Selected dishes</span>
                <span>Quantity &amp; price</span>
              </div>
              {lines.map((line) => (
                <div key={line.key} className="flex items-center justify-between gap-2.5 rounded-2xl border border-line bg-surface-2/60 p-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <div className="leaf-shape flex size-10 shrink-0 items-center justify-center bg-brand-soft text-brand-soft-ink">
                      <UtensilsCrossed className="size-4" aria-hidden />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="truncate font-display text-sm font-semibold text-ink">{line.name}</h4>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-subtle">
                        <DietMark diet={line.diet} size="sm" />
                        {line.variantLabel && <span className="font-semibold">{line.variantLabel}</span>}
                        <span>· {formatINR(line.unitPrice)} each</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="flex items-center gap-1 rounded-lg border border-line-strong bg-surface p-0.5">
                      <button
                        type="button"
                        onClick={() => setQuantity(line.key, line.quantity - 1)}
                        aria-label={line.quantity === 1 ? `Remove ${line.name}` : `Remove one ${line.name}`}
                        className="flex size-8 items-center justify-center rounded text-ink transition hover:bg-surface-2"
                      >
                        {line.quantity === 1 ? <Trash2 className="size-3.5 text-danger" aria-hidden /> : <Minus className="size-3.5" aria-hidden />}
                      </button>
                      <span className="w-5 text-center text-sm font-bold tabular-nums text-ink">{line.quantity}</span>
                      <button
                        type="button"
                        onClick={() => setQuantity(line.key, line.quantity + 1)}
                        aria-label={`Add one ${line.name}`}
                        className="flex size-8 items-center justify-center rounded text-ink transition hover:bg-surface-2"
                      >
                        <Plus className="size-3.5" aria-hidden />
                      </button>
                    </div>
                    <span className="min-w-14 text-right text-sm font-extrabold tabular-nums text-ink">
                      {formatINR(line.unitPrice * line.quantity)}
                    </span>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={addMoreDishes}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-brand/40 px-3 py-2 text-sm font-semibold text-brand-text transition hover:border-brand hover:bg-brand-soft/40"
              >
                <Plus className="size-4" aria-hidden /> Add more dishes from the menu
              </button>
            </div>

            {/* Complete your feast */}
            {complements.length > 0 && (
              <div className="rounded-2xl border-2 border-honey-500/40 bg-honey-chip/50 p-3 motion-safe:animate-glow">
                <div className="mb-2 flex items-center justify-between px-0.5">
                  <span className="flex items-center gap-1.5 font-display text-sm font-semibold text-ink">
                    <Sparkles className="size-4 text-honey-chip-ink" aria-hidden /> Complete your feast
                  </span>
                  <span className="rounded-full bg-honey-chip px-2 py-0.5 text-xs font-bold text-honey-chip-ink">1-tap add</span>
                </div>
                <div className="space-y-2">
                  {complements.map(({ item: dish, variant, reason }) => {
                    const diet = variant?.diet ?? dish.diet;
                    const price = variant?.price ?? dish.price;
                    return (
                      <div key={dish.id} className="flex items-center justify-between gap-2.5 rounded-2xl border border-line bg-surface p-2.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <DietMark diet={diet} />
                          <div className="min-w-0">
                            <h5 className="font-display text-sm font-semibold text-ink">
                              {dish.name}
                              {variant && <span className="font-sans text-xs font-medium text-ink-muted"> · {variant.label}</span>}
                            </h5>
                            <p className="line-clamp-1 text-xs text-ink-subtle">{reason}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            add(
                              variant
                                ? { key: `${dish.id}:${variant.id}`, itemId: dish.id, variantId: variant.id, variantLabel: variant.label, name: dish.name, diet, unitPrice: price }
                                : { key: dish.id, itemId: dish.id, name: dish.name, diet, unitPrice: price }
                            )
                          }
                          className="flex shrink-0 items-center gap-1 rounded-xl bg-honey-500 px-3 py-2 text-xs font-bold text-forest-950 transition hover:bg-honey-300"
                        >
                          <Plus className="size-3.5" aria-hidden /> Add · {formatINR(dishPct === null ? price : priceAfter(price, dishPct))}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Service type */}
            <fieldset className="space-y-1 pt-1">
              <legend className="mb-1 text-xs font-semibold text-ink-muted">Service type</legend>
              <div className={cn("grid gap-2", serviceTypes.length === 3 ? "grid-cols-3" : serviceTypes.length === 2 ? "grid-cols-2" : "grid-cols-1")}>
                {serviceTypes.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={orderType === value}
                    onClick={() => setOrderType(value)}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs transition",
                      orderType === value
                        ? "border-brand bg-brand-soft font-bold text-brand-soft-ink ring-1 ring-brand"
                        : "border-line bg-surface font-medium text-ink-muted hover:border-line-strong"
                    )}
                  >
                    <Icon className="size-4" aria-hidden /> {label}
                  </button>
                ))}
              </div>
            </fieldset>

            {/* Name & phone */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label htmlFor="tray-name" className="mb-1 block text-xs font-semibold text-ink-muted">
                  Your full name <span className="text-danger">*</span>
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
                  <input id="tray-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={NAME_MAX} placeholder="e.g. Suman Sengupta" className={field} />
                </div>
              </div>
              <div>
                <label htmlFor="tray-phone" className="mb-1 block text-xs font-semibold text-ink-muted">
                  Mobile phone <span className="text-danger">*</span>
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
                  <input id="tray-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" maxLength={16} placeholder="e.g. 9876543210" className={field} />
                </div>
              </div>
            </div>

            {/* Address / service info */}
            {orderType === "delivery" ? (
              <div className="space-y-2 rounded-2xl border border-honey-500/40 bg-honey-chip/40 p-2.5">
                <label htmlFor="tray-address" className="flex items-center gap-1 text-xs font-bold text-ink">
                  <MapPin className="size-3.5 text-brand-text" aria-hidden /> Delivery address <span className="text-danger">*</span>
                </label>
                <button
                  type="button"
                  onClick={locateMe}
                  disabled={locating}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-brand/40 bg-surface px-3 py-2 text-xs font-bold text-brand-text transition hover:bg-brand-soft disabled:opacity-60"
                >
                  {locating ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <LocateFixed className="size-4" aria-hidden />}
                  {locating ? "Finding your location…" : "Use my current location"}
                </button>
                {locateMsg && (
                  <p role="status" className={cn("text-[11px] font-semibold", locateMsg.ok ? "text-success-ink" : "text-danger-ink")}>
                    {locateMsg.text}
                    {locateMsg.ok && <span className="font-normal text-ink-subtle"> Address data © OpenStreetMap contributors.</span>}
                  </p>
                )}
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
                  <input id="tray-address" value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="street-address" maxLength={STREET_MAX} placeholder="Flat / house no., street, landmark" className={field} />
                </div>
                <div className="relative">
                  <Hash className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
                  <label htmlFor="tray-pincode" className="sr-only">
                    Pincode
                  </label>
                  <input
                    id="tray-pincode"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    inputMode="numeric"
                    autoComplete="postal-code"
                    placeholder="Pincode, e.g. 700059"
                    className={field}
                  />
                </div>
                <p className="text-xs text-ink-subtle">
                  {site.ordering.deliveryPincodes?.length
                    ? `We deliver to ${site.ordering.deliveryPincodes.join(", ")}. Add floor or landmark details so our rider finds you quickly.`
                    : "Add floor or landmark details so our rider finds you quickly."}
                </p>
              </div>
            ) : orderType === "takeaway" ? (
              <div className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 p-2.5 text-xs text-ink-muted">
                <ShoppingBag className="size-4 shrink-0 text-brand-text" aria-hidden />
                <span>
                  Pick up your parcel from our counter at <strong className="text-ink">{site.name}</strong>, {site.contact.addressLines.join(", ")}.
                </span>
              </div>
            ) : (
              <div className="space-y-1 rounded-2xl border border-honey-500/40 bg-honey-chip/40 p-2.5">
                <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  <UtensilsCrossed className="size-3.5 text-brand-text" aria-hidden /> Dine-in at {site.name}
                </p>
                <p className="text-xs text-ink-subtle">Freshly prepared and served to your table under the canopy.</p>
              </div>
            )}

            {/* Notes */}
            <div>
              <label htmlFor="tray-notes" className="mb-1 block text-xs font-semibold text-ink-muted">
                Special notes / cooking request (optional)
              </label>
              <div className="relative">
                <FileText className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
                <input id="tray-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={NOTES_MAX} placeholder="e.g. Less spicy, extra napkins" className={field} />
              </div>
            </div>

            {/* Coupon */}
            <div>
              <label htmlFor="tray-coupon" className="mb-1 block text-xs font-semibold text-ink-muted">
                Coupon code (optional)
              </label>
              <div className="relative">
                <Sparkles className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
                <input
                  id="tray-coupon"
                  value={coupon}
                  onChange={(e) => setCoupon(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 32))}
                  placeholder="e.g. CANOPY15"
                  autoComplete="off"
                  className={cn(field, "font-mono uppercase")}
                />
              </div>
            </div>

            {/* Payment preference */}
            <fieldset className="space-y-1.5 pt-0.5">
              <legend className="mb-1 text-xs font-semibold text-ink-muted">Payment preference</legend>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={payment === "cash"}
                  onClick={() => setPayment("cash")}
                  className={cn(
                    "flex flex-col rounded-xl border p-2.5 text-left transition",
                    payment === "cash" ? "border-brand bg-brand-soft/60 ring-1 ring-brand" : "border-line bg-surface hover:border-line-strong"
                  )}
                >
                  <span className="text-sm font-bold text-ink">{orderType === "delivery" ? "Pay on delivery" : "Pay at counter"}</span>
                  <span className="mt-0.5 text-xs text-ink-subtle">Cash or UPI when you receive it</span>
                </button>
                <button
                  type="button"
                  aria-pressed={payment === "upi"}
                  onClick={() => setPayment("upi")}
                  className={cn(
                    "flex flex-col rounded-xl border p-2.5 text-left transition",
                    payment === "upi" ? "border-success bg-success-soft ring-1 ring-success" : "border-line bg-surface hover:border-line-strong"
                  )}
                >
                  <span className="text-sm font-bold text-success-ink">Pay now via UPI</span>
                  <span className="mt-0.5 text-xs text-ink-subtle">Any UPI app, right after ordering</span>
                </button>
              </div>
              {payment === "upi" &&
                (store.upiVpa && online ? (
                  <p className="rounded-xl border border-success/30 bg-success-soft p-3 text-center text-xs text-success-ink">
                    After you place the order you&apos;ll get a button (and our UPI ID) to pay the exact amount. We mark it paid once we see the
                    payment.
                  </p>
                ) : (
                  <p className="rounded-xl border border-warning/30 bg-warning-soft p-3 text-center text-xs text-warning-ink">
                    Online UPI payment isn&apos;t set up yet. We&apos;ll share payment details when we confirm your order.
                  </p>
                ))}
            </fieldset>

            {belowMinimum && (
              <p className="rounded-xl border border-warning/30 bg-warning-soft p-3 text-center text-xs text-warning-ink">
                The minimum order is {formatINR(store.minOrder)}. Add {formatINR(store.minOrder - subtotal)} more to place it.
              </p>
            )}

            {/* Rendered only while the tray is open: Turnstile can't run inside a hidden dialog */}
            {online && isOpen && <TurnstileWidget ref={turnstile} action="checkout" onToken={setTurnstileToken} />}

            <p className="text-center text-[11px] text-ink-subtle">
              By placing an order you agree to our{" "}
              <Link href="/terms" className="underline">
                terms
              </Link>
              ,{" "}
              <Link href="/refund-policy" className="underline">
                cancellation &amp; refund policy
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="underline">
                privacy policy
              </Link>
              .
            </p>
          </div>

          {/* Pinned total & action */}
          <div className="mt-auto flex shrink-0 items-center justify-between gap-3 border-t border-line bg-surface pt-2.5">
            <div>
              <span className="block text-xs uppercase tracking-wider text-ink-subtle">
                Total ({totalItems} {totalItems === 1 ? "dish" : "dishes"})
                {coupon && online ? (couponDiscount !== null ? " · after coupon" : " · before coupon") : ""}
              </span>
              <p className="text-lg font-extrabold tabular-nums text-ink">{formatINR(payable)}</p>
              {offerDiscount !== null && offerDiscount > 0 && (
                <span className="block text-[11px] font-semibold text-brand-text">
                  Offer −{formatINR(offerDiscount)} <s className="font-normal text-ink-subtle">{formatINR(subtotal)}</s>
                </span>
              )}
              {couponDiscount !== null && couponDiscount > 0 && (
                <span className="block text-[11px] text-ink-subtle">Coupon −{formatINR(couponDiscount)} (confirmed when you order)</span>
              )}
              {online && store.webGst && <span className="block text-[11px] text-ink-subtle">{store.webGstInclusive ? "Prices include" : "incl."} GST {formatINR(webGst)} (CGST 2.5% + SGST 2.5%)</span>}
            </div>
            <button
              type="submit"
              disabled={submitting || belowMinimum || closedNow}
              aria-busy={submitting}
              className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-card transition hover:bg-brand-hover active:scale-[0.98] disabled:opacity-60"
            >
              {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ShoppingBag className="size-4" aria-hidden />}
              {submitting ? "Placing order…" : online ? "Place Order" : "Send on WhatsApp"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function OnlineSuccess({ sent, upiVpa, onDone }: { sent: Extract<Sent, { mode: "online" }>; upiVpa: string | null; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  return (
    <div className="flex flex-col items-center overflow-y-auto py-4 text-center">
      <div className="mb-3 flex size-14 items-center justify-center rounded-full bg-success-soft text-success">
        <CheckCircle2 className="size-8" aria-hidden />
      </div>
      <span className="mb-2 rounded-full border border-line bg-surface-2 px-3 py-1 font-mono text-sm font-bold text-ink">{sent.ref}</span>
      <h3 id="order-tray-title" className="text-h3 text-ink">
        {sent.replay ? "This order was already placed" : "Order placed!"}
      </h3>
      <p className="mt-2 max-w-sm text-sm text-ink-muted">
        {sent.replay ? "We already have this order (it went through on your earlier try). " : "Thank you. "}
        Your order of <strong className="text-ink">{formatINR(sent.total)}</strong>
        {sent.discount > 0 && <> (you saved {formatINR(sent.discount)})</>} is waiting for the kitchen to accept it. We&apos;ll call you if
        anything changes. Quote <strong className="text-ink">{sent.ref}</strong> if you call us on{" "}
        <a href={`tel:${site.contact.phoneE164}`} className="font-semibold text-brand-text underline">
          {site.contact.phoneDisplay}
        </a>
        .
      </p>
      {sent.upiLink && upiVpa && (
        <div className="mt-4 w-full max-w-sm space-y-2 rounded-2xl border border-success/30 bg-success-soft p-3">
          <a
            href={sent.upiLink}
            className="block rounded-xl bg-success px-5 py-2.5 text-sm font-bold text-surface shadow-card transition hover:opacity-90"
          >
            Pay {formatINR(sent.total)} with a UPI app
          </a>
          {/* upi:// links only open on phones; on a computer, scan the QR with a phone or pay to the UPI ID */}
          <button
            type="button"
            onClick={() => setShowQr((v) => !v)}
            aria-expanded={showQr}
            aria-controls="upi-qr"
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-success/40 bg-surface px-5 py-2 text-sm font-bold text-success-ink transition hover:bg-success-soft"
          >
            <QrCode className="size-4" aria-hidden /> {showQr ? "Hide QR code" : "Generate QR"}
          </button>
          {showQr && (
            <div id="upi-qr" className="flex flex-col items-center gap-1.5 py-1">
              <UpiQr link={sent.upiLink} label={`UPI QR code to pay ${formatINR(sent.total)} for order ${sent.ref}`} />
              <p className="text-[11px] text-success-ink/90">
                Scan with any UPI app. Amount {formatINR(sent.total)} and note &ldquo;Order {sent.ref}&rdquo; are filled in.
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(upiVpa);
                setCopied(true);
              } catch {
                /* the ID is visible anyway */
              }
            }}
            className="mx-auto flex items-center gap-1.5 text-xs font-semibold text-success-ink"
          >
            <Copy className="size-3.5" aria-hidden /> UPI ID: <span className="font-mono">{upiVpa}</span> {copied ? "· copied" : ""}
          </button>
          <p className="text-[11px] text-success-ink/90">Add {sent.ref} as the note. We mark the order paid once we see your payment.</p>
        </div>
      )}
      <button
        type="button"
        onClick={onDone}
        className="mt-5 rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-on-brand shadow-card transition hover:bg-brand-hover"
      >
        Back to the menu
      </button>
    </div>
  );
}
