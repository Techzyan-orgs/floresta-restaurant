"use client";

import {
  BarChart3,
  IndianRupee,
  ReceiptText,
  ShoppingBag,
  Trophy,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import {
  Card,
  CardTitle,
  Loading,
  Notice,
  PageHeader,
  StatCard,
  errorText,
} from "@/components/admin/ui";
import { istDateKey } from "@/lib/admin/types";
import { useT } from "@/lib/i18n/I18nProvider";
import * as L from "@/lib/i18n/labels";
import { DateRangePicker } from "@/components/admin/DateRangePicker";
import {
  addDaysKey,
  rangeBounds,
  type CustomRange,
  type RangePreset,
} from "@/lib/admin/dateRange";
import { cn, formatINR } from "@shared/lib/format";
import { apiGet } from "@/lib/api";
import type { AnalyticsStats } from "@/lib/admin/analyticsStats";

const PRESETS: RangePreset[] = ["7d", "1m", "3m", "6m", "1y", "all", "custom"];



/**
 * Sales history is manager-level data: the database shows staff only the last 48 hours
 * of orders (migration 0019), so for staff this page would be incomplete and misleading.
 */
export default function AnalyticsPage() {
  const { isManager } = useAdmin();
  const t = useT();
  if (!isManager) {
    return (
      <div>
        <PageHeader title={t("nav.analytics")} />
        <Notice tone="info">{t("an.managersOnly")}</Notice>
      </div>
    );
  }
  return <AnalyticsReport />;
}

/** Spicy Garden /admin/analytics: revenue by day, top dishes, order mix. Single-hue charts with hover values and a table view. */
function AnalyticsReport() {
  const t = useT();
  const [range, setRange] = useState<RangePreset>("7d");
  const [custom, setCustom] = useState<CustomRange>(() => {
    const today = istDateKey(new Date());
    return { from: addDaysKey(today, -29), to: today };
  });
  const bounds = rangeBounds(range, custom);
  const rangeError = typeof bounds === "string" ? bounds : null;
  const fromIso =
    typeof bounds === "string" ? null : (bounds.from?.toISOString() ?? null);
  const toIso =
    typeof bounds === "string" ? null : (bounds.to?.toISOString() ?? null);
  const fromKey = typeof bounds === "string" ? null : bounds.fromKey;
  const toKey = typeof bounds === "string" ? "" : bounds.toKey;
  const rangeId = `${fromIso}|${toIso}`;
  const [loaded, setLoaded] = useState<{ rangeId: string; stats: AnalyticsStats } | null>(null);
  const stats = !rangeError && loaded?.rangeId === rangeId ? loaded.stats : null;
  const [error, setError] = useState<string | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (rangeError) return;
    (async () => {
      try {
        // Every order in the range is read and summed up on the server; only the figures come back
        const res = await apiGet<{ stats: AnalyticsStats; truncated: boolean }>("analytics", { from: fromIso, to: toIso, fromKey, toKey });
        if (cancelled) return;
        setTruncated(res.truncated);
        setError(null);
        setLoaded({ rangeId, stats: res.stats });
      } catch (err) {
        if (!cancelled) setError(errorText(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rangeError, fromIso, toIso, fromKey, toKey, rangeId]);

  const hovered = hover != null && stats ? stats.days[hover] : null;

  return (
    <div>
      <PageHeader
        title={t("nav.analytics")}
        description={t("an.description")}
        actions={
          <DateRangePicker
            presets={PRESETS}
            value={range}
            onChange={setRange}
            custom={custom}
            onCustomChange={setCustom}
          />
        }
      />

      {error && <Notice tone="error">{error}</Notice>}
      {rangeError && <Notice tone="info">{L.rangeErrorText(t, rangeError)}</Notice>}
      {truncated && (
        <Notice tone="info">
          {t("an.truncated")}
        </Notice>
      )}
      {!stats ? (
        !error && !rangeError && <Loading label={t("an.loading")} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label={t("an.revenue")}
              value={formatINR(Math.round(stats.revenue))}
              hint={
                stats.discounts
                  ? t("an.afterDiscounts", { amount: formatINR(Math.round(stats.discounts)) })
                  : undefined
              }
              icon={<IndianRupee className="size-4" aria-hidden />}
              tone="accent"
            />
            <StatCard
              label={t("an.completed")}
              value={stats.count}
              hint={
                stats.openCount
                  ? t("an.inProgress", { n: stats.openCount, amount: formatINR(Math.round(stats.openValue)) })
                  : undefined
              }
              icon={<ShoppingBag className="size-4" aria-hidden />}
            />
            <StatCard
              label={t("an.average")}
              value={stats.count ? formatINR(Math.round(stats.aov)) : "—"}
              icon={<ReceiptText className="size-4" aria-hidden />}
              tone="info"
            />
            <StatCard
              label={t("an.cancelled")}
              value={stats.cancelled}
              hint={stats.refunded ? t("an.refunded", { n: stats.refunded }) : undefined}
              icon={<XCircle className="size-4" aria-hidden />}
              tone="danger"
            />
          </div>

          {/* Revenue by day: one series, one hue, hover value, table view */}
          <Card>
            <CardTitle
              icon={
                <BarChart3 className="size-4 text-brand-text" aria-hidden />
              }
            >
              {stats.monthly ? t("an.byMonth") : t("an.byDay")}
            </CardTitle>
            <div className="mb-2 h-5 text-xs text-ink-muted" aria-live="polite">
              {hovered ? (
                <>
                  <strong className="text-ink">{hovered.label}</strong> ·{" "}
                  {formatINR(Math.round(hovered.revenue))} · {t.n("an.orders", hovered.orders)}
                </>
              ) : (
                t(stats.monthly ? "an.peakMonth" : "an.peakDay", { amount: formatINR(Math.round(stats.maxDay === 1 ? 0 : stats.maxDay)) })
              )}
            </div>
            <div className="relative h-48">
              {/* recessive gridlines at 50% and 100% */}
              <div
                className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-line"
                aria-hidden
              />
              <div
                className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-line"
                aria-hidden
              />
              <div
                className="absolute inset-0 flex items-end gap-0.5 border-b border-line-strong"
                onMouseLeave={() => setHover(null)}
              >
                {stats.days.map((d, i) => (
                  <button
                    key={d.key}
                    type="button"
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    aria-label={t("an.bar", { label: d.label, amount: formatINR(Math.round(d.revenue)), n: d.orders })}
                    className="group flex h-full flex-1 items-end justify-center focus:outline-none"
                  >
                    <span
                      className={cn(
                        "w-full max-w-8 rounded-t-[4px] transition-colors",
                        hover === i ? "bg-brand-hover" : "bg-brand",
                        d.revenue === 0 && "bg-transparent",
                      )}
                      style={{
                        height: `${(d.revenue / stats.maxDay) * 100}%`,
                        minHeight: d.revenue > 0 ? 2 : 0,
                      }}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-1.5 flex justify-between text-[10px] text-ink-subtle">
              <span>{stats.days[0]?.label}</span>
              <span>{stats.days.at(-1)?.label}</span>
            </div>
            <details className="mt-3 text-xs">
              <summary className="cursor-pointer font-semibold text-ink-muted hover:text-ink">
                {t("an.table")}
              </summary>
              <table className="mt-2 w-full text-left">
                <thead className="text-ink-subtle">
                  <tr>
                    <th className="py-1 font-semibold">{stats.monthly ? t("g1.month") : t("an.day")}</th>
                    <th className="py-1 text-right font-semibold">{t("an.orders")}</th>
                    <th className="py-1 text-right font-semibold">{t("an.revenue")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-ink">
                  {stats.days.map((d) => (
                    <tr key={d.key}>
                      <td className="py-1">{d.label}</td>
                      <td className="py-1 text-right tabular-nums">
                        {d.orders}
                      </td>
                      <td className="py-1 text-right tabular-nums">
                        {formatINR(Math.round(d.revenue))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </Card>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardTitle
                icon={<Trophy className="size-4 text-honey-500" aria-hidden />}
              >
                {t("an.top")}
              </CardTitle>
              {stats.top.length === 0 ? (
                <p className="py-6 text-center text-sm text-ink-muted">
                  {t("an.noDishes")}
                </p>
              ) : (
                <ol className="space-y-2.5">
                  {stats.top.map((dish, i) => (
                    <li key={dish.name} className="text-sm">
                      <div className="flex justify-between gap-3">
                        <span className="truncate text-ink">
                          <span className="mr-2 text-xs font-bold text-ink-subtle">
                            {i + 1}
                          </span>
                          {dish.name}
                        </span>
                        <span className="shrink-0 tabular-nums text-ink-muted">
                          <strong className="text-ink">{dish.qty}</strong> {t("an.sold")} ·{" "}
                          {formatINR(Math.round(dish.revenue))}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-surface-2">
                        <div
                          className="h-full rounded-full bg-brand"
                          style={{ width: `${(dish.qty / stats.maxTop) * 100}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Card>

            <div className="space-y-4">
              <MixCard
                title={t("an.types")}
                rows={stats.types.map(([k, v]) => [t.dyn(`orderType.${k}`, k), v])}
                total={stats.count}
              />
              <MixCard
                title={t("an.payments")}
                rows={stats.payments.map(([k, v]) => [
                  L.paymentModeLabel(t, k),
                  v,
                ])}
                total={stats.count}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MixCard({
  title,
  rows,
  total,
}: {
  title: string;
  rows: [string, number][];
  total: number;
}) {
  const t = useT();
  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">{t("an.noOrders")}</p>
      ) : (
        <ul className="space-y-2.5">
          {rows.map(([label, value]) => {
            const pct = total ? Math.round((value / total) * 100) : 0;
            return (
              <li key={label} className="text-sm">
                <div className="flex justify-between">
                  <span className="text-ink">{label}</span>
                  <span className="tabular-nums text-ink-muted">
                    {value} · {pct}%
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-surface-2">
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
