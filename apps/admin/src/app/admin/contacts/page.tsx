"use client";

import { BellOff, CalendarCheck, Contact, Download, MessageSquare, Search, ShoppingBag, Trash2, Users } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { EmptyState, Loading, ManagerOnly, Notice, PageHeader, StatCard, errorText, inputClass, useLoader } from "@/components/admin/ui";
import { downloadCsv, toCsv } from "@/lib/admin/csv";
import { fmtDateTime, istDateKey } from "@/lib/admin/types";
import { cn } from "@shared/lib/format";
import { apiGet, apiPost } from "@/lib/api";
import { useT } from "@/lib/i18n/I18nProvider";
import { activeTranslator } from "@/lib/i18n/translate";

interface OptinRow {
  id: string;
  phone: string;
  name: string | null;
  status: "subscribed" | "unsubscribed";
  source: string;
  consent_text: string;
  opted_in_at: string;
  opted_out_at: string | null;
}

interface CustomerRow {
  phone: string;
  name: string | null;
  order_count: number;
  first_seen_at: string;
  last_order_at: string | null;
}

interface BookingRow {
  phone: string;
  name: string;
  booking_date: string;
  created_at: string;
}

/** One person, merged by phone number from every place the website collects a number */
interface ContactEntry {
  phone: string;
  name: string | null;
  firstSeen: string;
  orders: number;
  lastOrder: string | null;
  bookings: number;
  lastBooking: string | null;
  optin: OptinRow | null;
}

type Filter = "all" | "customers" | "bookings" | "subscribed" | "unsubscribed";


/**
 * Every guest who left a phone number, in one list:
 *   - placed an order (website or counter): public.cafe_customers, filled by the
 *     database whenever an order is placed with a phone number
 *   - requested a booking: public.reservations
 *   - opted in to WhatsApp offers: public.whatsapp_optins (with consent proof)
 * Merged by phone number. Managers/owners only (RLS). Nothing is sent from here;
 * only people marked "WhatsApp: subscribed" may get offer messages.
 */
export default function ContactsPage() {
  const { isManager } = useAdmin();
  const t = useT();
  const [contacts, setContacts] = useState<ContactEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [busyPhone, setBusyPhone] = useState<string | null>(null);

  const load = useCallback(async () => {
    let res: { customers: CustomerRow[]; optins: OptinRow[] | null; bookings: BookingRow[] | null };
    try {
      res = await apiGet("contacts");
    } catch (err) {
      setError(errorText(err));
      setContacts([]);
      return;
    }
    const cust = { data: res.customers };
    const optins = { data: res.optins, error: res.optins === null };
    const books = { data: res.bookings, error: res.bookings === null };
    // The opt-in and booking tables come from later migrations; without them the list still works
    const tr = activeTranslator();
    const problems = [optins.error && tr("ct.optins"), books.error && tr("ct.bookings")].filter(Boolean);
    setError(problems.length ? tr("ct.missing", { what: problems.join(tr("ct.and")) }) : null);

    const byPhone = new Map<string, ContactEntry>();
    const get = (phone: string, seen: string) => {
      let c = byPhone.get(phone);
      if (!c) {
        c = { phone, name: null, firstSeen: seen, orders: 0, lastOrder: null, bookings: 0, lastBooking: null, optin: null };
        byPhone.set(phone, c);
      }
      if (seen < c.firstSeen) c.firstSeen = seen;
      return c;
    };
    for (const b of books.data ?? []) {
      const c = get(b.phone, b.created_at);
      c.bookings += 1;
      if (!c.lastBooking || b.booking_date > c.lastBooking) c.lastBooking = b.booking_date;
      c.name = b.name || c.name; // latest booking name (rows are oldest first)
    }
    for (const r of cust.data ?? []) {
      const c = get(r.phone, r.first_seen_at);
      c.orders = r.order_count;
      c.lastOrder = r.last_order_at;
      if (r.name) c.name = r.name;
    }
    for (const o of optins.data ?? []) {
      const c = get(o.phone, o.opted_in_at);
      c.optin = o;
      if (o.name) c.name = o.name;
    }
    setContacts([...byPhone.values()].sort((a, b) => b.firstSeen.localeCompare(a.firstSeen)));
  }, []);

  useLoader(isManager ? load : noop);

  const stats = useMemo(() => {
    const all = contacts ?? [];
    return {
      total: all.length,
      customers: all.filter((c) => c.orders > 0).length,
      bookings: all.filter((c) => c.bookings > 0).length,
      subscribed: all.filter((c) => c.optin?.status === "subscribed").length,
    };
  }, [contacts]);

  const q = query.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, "");
  const visible = (contacts ?? []).filter((c) => {
    const pass =
      filter === "all" ||
      (filter === "customers" && c.orders > 0) ||
      (filter === "bookings" && c.bookings > 0) ||
      (filter === "subscribed" && c.optin?.status === "subscribed") ||
      (filter === "unsubscribed" && c.optin?.status === "unsubscribed");
    return pass && (!q || (c.name ?? "").toLowerCase().includes(q) || (qDigits.length >= 3 && c.phone.includes(qDigits)));
  });

  const exportCsv = () => {
    const csv = toCsv(
      ["Name", "Phone", "First seen (IST)", "Orders", "Last order (IST)", "Bookings", "Last booking date", "WhatsApp offers", "Opted in (IST)", "Opted out (IST)", "Consent wording"],
      visible.map((c) => [
        c.name,
        `+91 ${c.phone}`,
        fmtDateTime(c.firstSeen),
        c.orders,
        c.lastOrder ? fmtDateTime(c.lastOrder) : "",
        c.bookings,
        c.lastBooking ?? "",
        c.optin ? (c.optin.status === "subscribed" ? "Subscribed" : "Opted out") : "Not asked",
        c.optin ? fmtDateTime(c.optin.opted_in_at) : "",
        c.optin?.opted_out_at ? fmtDateTime(c.optin.opted_out_at) : "",
        c.optin?.consent_text ?? "",
      ])
    );
    downloadCsv(`floresta-contacts-${filter}-${istDateKey(new Date())}.csv`, csv);
  };

  const unsubscribe = async (c: ContactEntry) => {
    if (!c.optin || !window.confirm(t("ct.confirmStop", { who: c.name ?? c.phone }))) return;
    setBusyPhone(c.phone);
    try {
      await apiPost("contacts/unsubscribe", { id: c.optin.id });
    } catch (err) {
      setBusyPhone(null);
      return setError(errorText(err));
    }
    setBusyPhone(null);
    await load();
  };

  const removeOptin = async (c: ContactEntry) => {
    if (!c.optin || !window.confirm(t("ct.confirmDelete", { who: c.name ?? c.phone }))) return;
    setBusyPhone(c.phone);
    try {
      await apiPost("contacts/delete", { id: c.optin.id });
    } catch (err) {
      setBusyPhone(null);
      return setError(errorText(err));
    }
    setBusyPhone(null);
    await load();
  };

  return (
    <div>
      <PageHeader
        title={t("ct.title")}
        description={t("ct.description")}
        actions={
          isManager && contacts && contacts.length > 0 ? (
            <button
              type="button"
              onClick={exportCsv}
              disabled={visible.length === 0}
              className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand shadow-sm transition hover:bg-brand-hover disabled:opacity-60"
            >
              <Download className="size-4" aria-hidden /> {t("ct.export", { n: visible.length })}
            </button>
          ) : null
        }
      />

      {!isManager ? (
        <ManagerOnly />
      ) : !contacts ? (
        <Loading label={t("ct.loading")} />
      ) : (
        <div className="space-y-5">
          {error && <Notice tone="error">{error}</Notice>}

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label={t("ct.title")} value={stats.total} icon={<Users className="size-4" aria-hidden />} />
            <StatCard label={t("ct.haveOrdered")} value={stats.customers} icon={<ShoppingBag className="size-4" aria-hidden />} tone="accent" />
            <StatCard label={t("ct.haveBooked")} value={stats.bookings} icon={<CalendarCheck className="size-4" aria-hidden />} tone="info" />
            <StatCard label={t("ct.waOffers")} value={stats.subscribed} hint={t("ct.subscribed")} icon={<MessageSquare className="size-4" aria-hidden />} />
          </div>

          <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t("ct.filter")}>
                {(
                  [
                    ["all", "ct.fAll"],
                    ["customers", "ct.fOrdered"],
                    ["bookings", "ct.fBooked"],
                    ["subscribed", "ct.fSubscribed"],
                    ["unsubscribed", "ct.optedOut"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={filter === id}
                    onClick={() => setFilter(id)}
                    className={cn("rounded-xl px-3.5 py-2 text-xs font-semibold transition", filter === id ? "bg-brand text-on-brand shadow-sm" : "border border-line bg-surface text-ink-muted hover:text-ink")}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("ct.searchPh")} aria-label={t("ct.search")} className={cn(inputClass, "w-full pl-9 sm:w-64")} />
              </div>
            </div>

            {visible.length === 0 ? (
              <div className="p-4">
                <EmptyState icon={<Contact className="size-6" aria-hidden />} title={contacts.length === 0 ? t("ct.emptyTitle") : t("ct.noMatches")}>
                  {contacts.length === 0 ? t("ct.emptyBody") : t("ct.tryAnother")}
                </EmptyState>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] text-left text-sm">
                  <thead className="bg-surface-2 text-xs font-semibold text-ink-muted">
                    <tr>
                      <th scope="col" className="px-4 py-2.5">{t("ct.name")}</th>
                      <th scope="col" className="px-4 py-2.5">{t("ct.phone")}</th>
                      <th scope="col" className="px-4 py-2.5">{t("ct.from")}</th>
                      <th scope="col" className="px-4 py-2.5 text-right">{t("ct.orders")}</th>
                      <th scope="col" className="px-4 py-2.5">{t("ct.lastOrder")}</th>
                      <th scope="col" className="px-4 py-2.5 text-right">{t("ct.bookingsCol")}</th>
                      <th scope="col" className="px-4 py-2.5">{t("ct.waOffers")}</th>
                      <th scope="col" className="px-4 py-2.5 text-right">
                        <span className="sr-only">{t("ct.actions")}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {visible.map((c) => (
                      <tr key={c.phone} className="align-middle hover:bg-surface-2/60">
                        <td className="px-4 py-2.5 font-medium text-ink">{c.name ?? <span className="text-ink-subtle">{t("ct.notGiven")}</span>}</td>
                        <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-ink">
                          <a href={`tel:+91${c.phone}`} className="hover:underline">
                            +91 {c.phone.slice(0, 5)} {c.phone.slice(5)}
                          </a>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="flex flex-wrap gap-1">
                            {c.orders > 0 && <Tag tone="accent">{t("ct.tagOrder")}</Tag>}
                            {c.bookings > 0 && <Tag tone="info">{t("ct.tagBooking")}</Tag>}
                            {c.optin && <Tag tone="success">WhatsApp</Tag>}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-ink">{c.orders}</td>
                        <td className="px-4 py-2.5 text-xs text-ink-muted">{c.lastOrder ? fmtDateTime(c.lastOrder) : "—"}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-ink">{c.bookings}</td>
                        <td className="px-4 py-2.5">
                          {c.optin ? (
                            <span
                              title={c.optin.status === "subscribed" ? c.optin.consent_text : c.optin.opted_out_at ? t("ct.optedOutAt", { when: fmtDateTime(c.optin.opted_out_at) }) : undefined}
                              className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", c.optin.status === "subscribed" ? "bg-success-soft text-success-ink" : "bg-surface-2 text-ink-muted")}
                            >
                              {c.optin.status === "subscribed" ? t("ct.subscribed") : t("ct.optedOut")}
                            </span>
                          ) : (
                            <span className="text-xs text-ink-subtle">{t("ct.notAsked")}</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          {c.optin && (
                            <div className="flex justify-end gap-1">
                              {c.optin.status === "subscribed" && (
                                <button
                                  type="button"
                                  onClick={() => void unsubscribe(c)}
                                  disabled={busyPhone === c.phone}
                                  title={t("ct.stopTitle")}
                                  aria-label={t("ct.stopLabel", { who: c.name ?? c.phone })}
                                  className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-2 hover:text-ink disabled:opacity-50"
                                >
                                  <BellOff className="size-4" aria-hidden />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void removeOptin(c)}
                                disabled={busyPhone === c.phone}
                                title={t("ct.deleteTitle")}
                                aria-label={t("ct.deleteLabel", { who: c.name ?? c.phone })}
                                className="rounded-lg p-1.5 text-ink-muted transition hover:bg-danger-soft hover:text-danger-ink disabled:opacity-50"
                              >
                                <Trash2 className="size-4" aria-hidden />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <p className="text-xs text-ink-subtle">
            {t("ct.footnote")}
          </p>
        </div>
      )}
    </div>
  );
}

function Tag({ tone, children }: { tone: "accent" | "info" | "success"; children: string }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[11px] font-bold",
        tone === "accent" && "bg-accent-soft text-accent-soft-ink",
        tone === "info" && "bg-info-soft text-info-ink",
        tone === "success" && "bg-success-soft text-success-ink"
      )}
    >
      {children}
    </span>
  );
}

const noop = async () => {};
