"use client";

import { ArrowRight, BellRing, Clock, IndianRupee, ReceiptText, ShoppingBag, Sparkles, TrendingUp, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { Card, CardTitle, Loading, PageHeader, StatCard } from "@/components/admin/ui";
import { computeStatus } from "@shared/components/store/StoreSettings";
import { ORDER_TYPE_LABEL, STATUS_LABEL, STATUS_TONE, fmtDateTime, num, timeAgo, type OfferRow, type OrderRow } from "@/lib/admin/types";
import { site } from "@shared/config/site";
import { closurePhase, closureRange } from "@shared/lib/closure";
import { cn, formatINR } from "@shared/lib/format";
import { apiGet } from "@/lib/api";

interface Summary {
  today: OrderRow[];
  recent: OrderRow[];
  offer: OfferRow | null;
  soldOut: number;
  dishes: number;
}

/** Spicy Garden /admin overview: today's numbers, live status, offer, recent orders. */
export default function AdminOverviewPage() {
  const { storeSettings, orderVersion, pendingCount, user } = useAdmin();
  const [data, setData] = useState<Summary | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const summary = await apiGet<Summary>("overview", undefined);
        if (!cancelled) setData(summary);
      } catch {
        // keep showing the last figures; the next order event or visit tries again
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderVersion]);

  const status = computeStatus(storeSettings, new Date());
  const closureNow = closurePhase(storeSettings.closure, new Date(), site.timezone);
  const valid = data?.today.filter((o) => o.status !== "cancelled") ?? [];
  const revenue = valid.reduce((s, o) => s + num(o.total), 0);
  const hour = Number(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: false }).format(new Date()));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div>
      <PageHeader title={greeting} description={`Signed in as ${user.email}. Here's how today is going.`} />

      {!data ? (
        <Loading />
      ) : (
        <div className="space-y-6">
          {pendingCount > 0 && (
            <Link href="/admin/orders" className="flex items-center justify-between gap-3 rounded-2xl border border-danger/40 bg-danger-soft p-4 text-danger-ink transition hover:border-danger">
              <span className="flex items-center gap-3 text-sm font-bold">
                <BellRing className="size-5 animate-bounce" aria-hidden />
                {pendingCount} new {pendingCount === 1 ? "order is" : "orders are"} waiting to be accepted
              </span>
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Orders today" value={valid.length} hint={`${data.today.length - valid.length} cancelled`} icon={<ShoppingBag className="size-4" aria-hidden />} />
            <StatCard label="Revenue today" value={formatINR(Math.round(revenue))} hint="Excludes cancelled orders" icon={<IndianRupee className="size-4" aria-hidden />} tone="accent" />
            <StatCard label="Average order" value={valid.length ? formatINR(Math.round(revenue / valid.length)) : "—"} icon={<ReceiptText className="size-4" aria-hidden />} tone="info" />
            <StatCard label="Sold out dishes" value={`${data.soldOut} / ${data.dishes}`} hint="Marked unavailable" icon={<UtensilsCrossed className="size-4" aria-hidden />} tone="danger" />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardTitle icon={<ReceiptText className="size-4 text-brand-text" aria-hidden />} action={<Link href="/admin/orders" className="text-xs font-semibold text-brand-text hover:underline">All orders →</Link>}>
                Recent orders
              </CardTitle>
              {data.recent.length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-muted">No orders yet. They&apos;ll show up here the moment a customer orders.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {data.recent.map((o) => (
                    <li key={o.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="font-semibold text-ink">
                          {o.order_ref} <span className="font-normal text-ink-muted">· {o.customer_name?.trim() || "No name"}</span>
                        </p>
                        <p className="text-xs text-ink-subtle" title={fmtDateTime(o.created_at)}>
                          {ORDER_TYPE_LABEL[o.order_type]} · {timeAgo(o.created_at)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", STATUS_TONE[o.status])}>{STATUS_LABEL[o.status] ?? o.status}</span>
                        <span className="w-16 text-right font-bold tabular-nums text-ink">{formatINR(num(o.total))}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <div className="space-y-4">
              <Card>
                <CardTitle icon={<Clock className="size-4 text-brand-text" aria-hidden />} action={<Link href="/admin/timing" className="text-xs font-semibold text-brand-text hover:underline">Edit</Link>}>
                  Store status
                </CardTitle>
                <p className={cn("text-lg font-bold", status.state === "closed" ? "text-danger-ink" : "text-success-ink")}>{status.label}</p>
                <p className="text-sm text-ink-muted">{status.detail}</p>
                {storeSettings.manualStatus !== "auto" && <p className="mt-2 rounded-lg bg-warning-soft px-2 py-1 text-xs text-warning-ink">Manual override is on ({storeSettings.manualStatus}).</p>}
                {closureNow !== "none" && (
                  <p className={cn("mt-2 rounded-lg px-2 py-1 text-xs", closureNow === "closed" ? "bg-danger-soft text-danger-ink" : "bg-warning-soft text-warning-ink")}>
                    {closureNow === "closed" ? "Closed for" : "Closure coming up:"} {closureRange(storeSettings.closure) ?? "now"}. The website shows the notice.
                  </p>
                )}
              </Card>

              <Card>
                <CardTitle icon={<Sparkles className="size-4 text-accent-text" aria-hidden />} action={<Link href="/admin/offers" className="text-xs font-semibold text-brand-text hover:underline">Manage</Link>}>
                  Live offer
                </CardTitle>
                {data.offer ? (
                  <>
                    <p className="font-semibold text-ink">{data.offer.title}</p>
                    <p className="text-xs text-ink-muted">
                      {data.offer.coupon_code ? `Code ${data.offer.coupon_code} · ` : ""}ends {fmtDateTime(data.offer.ends_at)}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-ink-muted">No offer is live. The offer banner is hidden on the website.</p>
                )}
              </Card>

              <Link href="/admin/analytics" className="flex items-center justify-between rounded-2xl border border-line bg-surface p-4 text-sm font-semibold text-ink shadow-card transition hover:border-brand">
                <span className="flex items-center gap-2">
                  <TrendingUp className="size-4 text-brand-text" aria-hidden /> Sales analytics
                </span>
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
