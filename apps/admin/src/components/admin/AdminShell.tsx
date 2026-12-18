"use client";

import {
  BellRing,
  CalendarCheck,
  Clock,
  ExternalLink,
  FolderTree,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Contact,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  UtensilsCrossed,
  UsersRound,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { site } from "@shared/config/site";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { computeStatus } from "@shared/components/store/StoreSettings";
import { formatINR, cn } from "@shared/lib/format";
import { AdminProvider, useAdmin } from "./AdminProvider";
import { AppearancePicker, useAdminThemeAttribute } from "./AppearancePicker";
import { IdleLock, clearLock, lockNow } from "./IdleLock";
import { apiPost } from "@/lib/api";
import { Logo } from "@shared/components/ui/Logo";
import { useT } from "@/lib/i18n/I18nProvider";
import { customerLabel, orderTypeLabel, storeStatusText } from "@/lib/i18n/labels";
import { LanguageSwitcher } from "./LanguageSwitcher";

const MFA_NUDGE_KEY = "floresta_admin_mfa_nudge_dismissed";

const NAV = [
  { label: "nav.overview", href: "/admin", icon: LayoutDashboard },
  { label: "nav.orders", href: "/admin/orders", icon: ShoppingBag, badge: "orders" },
  { label: "nav.bookings", href: "/admin/bookings", icon: CalendarCheck, badge: "bookings" },
  { label: "nav.timing", href: "/admin/timing", icon: Clock },
  { label: "nav.payments", href: "/admin/payments", icon: Wallet },
  { label: "nav.offers", href: "/admin/offers", icon: Sparkles },
  // Sales history and the customer book are manager-level data (the database hides them from staff)
  { label: "nav.analytics", href: "/admin/analytics", icon: TrendingUp, managerOnly: true },
  { label: "nav.menu", href: "/admin/menu", icon: UtensilsCrossed },
  { label: "nav.categories", href: "/admin/categories", icon: FolderTree },
  { label: "nav.contacts", href: "/admin/contacts", icon: Contact, managerOnly: true },
  { label: "nav.staff", href: "/admin/staff", icon: UsersRound, ownerOnly: true },
  { label: "nav.security", href: "/admin/security", icon: ShieldCheck },
] as const;

/** Login renders bare; every other /admin page gets the provider + Spicy Garden's sidebar layout. */
export function AdminRoot({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  useAdminThemeAttribute();
  // Sign-in and password reset render bare (no session yet)
  if (pathname === "/admin/login") return <>{children}</>;
  return (
    <AdminProvider>
      <AdminShell>{children}</AdminShell>
    </AdminProvider>
  );
}

function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}


function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const admin = useAdmin();
  const t = useT();
  const { cafe, storeSettings, pendingCount, pendingBookings, soundEnabled, toggleSound, chimeStyle, setChimeStyle, playChime, alert, dismissAlert, realtimeConnected } = admin;
  const [mobileOpen, setMobileOpen] = useState(false);
  // On the Orders page, once no order is waiting to be accepted (all accepted or cancelled), the new-order banner has done its job
  useEffect(() => {
    if (alert && pendingCount === 0 && pathname.startsWith("/admin/orders")) dismissAlert();
  }, [alert, pendingCount, pathname, dismissAlert]);
  const now = useNow();
  const status = computeStatus(storeSettings, now);
  const isOpen = status.state !== "closed";
  const statusText = storeStatusText(t, status);

  const logout = async () => {
    clearLock();
    // The server ends the Supabase session and deletes the session cookie
    await apiPost("auth/logout").catch(() => undefined);
    router.replace("/admin/login");
  };
  // "Later" is remembered on this device, so the reminder doesn't come back
  const [mfaNudgeHidden, setMfaNudgeHiddenState] = useState(() => typeof window !== "undefined" && localStorage.getItem(MFA_NUDGE_KEY) === "1");
  const setMfaNudgeHidden = (v: boolean) => {
    setMfaNudgeHiddenState(v);
    try {
      localStorage.setItem(MFA_NUDGE_KEY, v ? "1" : "0");
    } catch {
      // storage unavailable: hidden for this visit only
    }
  };
  const showMfaNudge = admin.isManager && !admin.mfaEnabled && !mfaNudgeHidden && pathname !== "/admin/security";

  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

  const navLinks = (onNavigate?: () => void) =>
    NAV.filter((item) => (!("ownerOnly" in item) || admin.isOwner) && (!("managerOnly" in item) || admin.isManager)).map((item) => {
      const Icon = item.icon;
      const active = isActive(item.href);
      const n = "badge" in item ? (item.badge === "orders" ? pendingCount : pendingBookings) : 0;
      const badge = n > 0 ? n : undefined;
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold transition",
            active ? "bg-brand text-on-brand shadow-md shadow-brand/25" : "text-ink-muted hover:bg-surface-2 hover:text-brand-text"
          )}
        >
          <span className="flex items-center gap-2.5">
            <Icon className="size-4 shrink-0" aria-hidden />
            {t(item.label)}
          </span>
          {badge !== undefined && (
            <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold", active ? "bg-surface text-brand-text" : "animate-pulse bg-danger text-on-danger")}>
              {badge}
            </span>
          )}
        </Link>
      );
    });

  return (
    <IdleLock email={admin.user.email} pendingOrders={pendingCount} pendingBookings={pendingBookings} startedLocked={admin.startedLocked} onSignOut={() => void logout()}>
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-canvas md:flex-row">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col justify-between overflow-y-auto border-r border-line bg-surface p-5 md:flex">
        <div className="space-y-4">
          <Link href="/admin" className="flex items-center gap-2.5">
            <Logo className="h-10 shrink-0 rounded-md" />
            <span>
              <span className="admin-wordmark block font-display text-base font-semibold leading-tight text-ink">{cafe.name}</span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-text">{t("shell.portal")}</span>
            </span>
          </Link>

          {/* Live status card */}
          <Link
            href="/admin/timing"
            className={cn(
              "group block rounded-2xl border p-3 transition",
              isOpen ? "border-success/30 bg-success-soft hover:border-success" : "border-danger/30 bg-danger-soft hover:border-danger"
            )}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span className={cn("size-2 rounded-full", isOpen ? "animate-pulse bg-success" : "bg-danger")} />
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink">{isOpen ? t("store.open") : t("store.closed")}</span>
              </span>
              <span className="text-[10px] font-semibold text-ink-subtle transition group-hover:text-brand-text">{t("shell.editStatus")}</span>
            </div>
            <p className="mt-1 truncate text-[10.5px] font-medium text-ink-muted">
              {statusText.label}
              {statusText.detail ? ` · ${statusText.detail}` : ""}
            </p>
          </Link>

          <nav className="space-y-1.5" aria-label={t("nav.label")}>
            {navLinks()}
          </nav>
        </div>

        <div className="space-y-3 border-t border-line pt-4">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={toggleSound}
              className={cn(
                "flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition",
                soundEnabled ? "border-success/40 bg-success-soft text-success-ink" : "border-line bg-surface-2 text-ink-muted"
              )}
            >
              <span className="flex items-center gap-2">
                {soundEnabled ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
                {t("shell.soundAlerts")}
              </span>
              <span className="text-[10px] font-bold uppercase">{soundEnabled ? t("common.on") : t("common.off")}</span>
            </button>
            {soundEnabled && (
              <>
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface-2 p-1 text-[11px] font-semibold" role="radiogroup" aria-label={t("shell.alertSound")}>
                  {(
                    [
                      ["loud", "shell.loudBell"],
                      ["soft", "shell.softChime"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={chimeStyle === value}
                      onClick={() => setChimeStyle(value)}
                      className={cn("rounded-lg px-2 py-1 transition", chimeStyle === value ? "bg-surface text-ink shadow-card" : "text-ink-muted hover:text-ink")}
                    >
                      {t(label)}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={playChime} className="w-full py-1 text-center text-[11px] font-medium text-success-ink hover:underline">
                  {t("shell.testSound")}
                </button>
              </>
            )}
            <p className="flex items-center justify-center gap-1 text-[10px] text-ink-subtle" title={t("shell.liveUpdates")}>
              {realtimeConnected ? <Wifi className="size-3" aria-hidden /> : <WifiOff className="size-3" aria-hidden />}
              {realtimeConnected ? t("shell.liveOn") : t("shell.reconnecting")}
            </p>
          </div>

          <LanguageSwitcher />

          <AppearancePicker />

          <Link
            href={`${site.url}/`}
            target="_blank"
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-ink-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <span className="flex items-center gap-2">
              <Sparkles className="size-4 text-brand-text" aria-hidden /> {t("shell.viewSite")}
            </span>
            <ExternalLink className="size-3.5" aria-hidden />
          </Link>

          <button
            type="button"
            onClick={lockNow}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-ink-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <Lock className="size-4" aria-hidden /> {t("shell.lockScreen")}
          </button>
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-danger-ink transition hover:bg-danger-soft"
          >
            <LogOut className="size-4" aria-hidden /> {t("shell.logOut")}
          </button>
        </div>
      </aside>

      {/* Mobile header */}
      <header className="sticky top-0 z-30 flex shrink-0 items-center justify-between border-b border-line bg-surface px-4 py-3 md:hidden">
        <Link href="/admin" className="flex items-center gap-2">
          <Logo className="h-8 shrink-0 rounded-md" />
          <span className="admin-wordmark font-display text-base font-semibold text-ink">{cafe.name}</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/timing"
            className={cn(
              "flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold",
              isOpen ? "border-success/40 bg-success-soft text-success-ink" : "border-danger/40 bg-danger-soft text-danger-ink"
            )}
          >
            <span className={cn("size-1.5 rounded-full", isOpen ? "animate-pulse bg-success" : "bg-danger")} />
            {isOpen ? t("store.open") : t("store.closed")}
          </Link>
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundEnabled ? t("shell.chimeOff") : t("shell.chimeOn")}
            className={cn("rounded-lg border p-2", soundEnabled ? "border-success/40 bg-success-soft text-success-ink" : "border-line bg-surface-2 text-ink-subtle")}
          >
            {soundEnabled ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
          </button>
          <AppearancePicker compact />
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={t("nav.toggle")}
            aria-expanded={mobileOpen}
            className="rounded-lg bg-surface-2 p-2 text-ink"
          >
            {mobileOpen ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </button>
        </div>
      </header>

      {mobileOpen && (
        <div className="shrink-0 space-y-2 border-b border-line bg-surface px-4 py-3 md:hidden">
          {navLinks(() => setMobileOpen(false))}
          <LanguageSwitcher className="pt-1" />
          <button type="button" onClick={logout} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-danger-ink">
            <LogOut className="size-4" aria-hidden /> {t("shell.logOut")}
          </button>
        </div>
      )}

      {/* Main */}
      <main className="relative h-full w-full max-w-7xl flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
        {alert && (
          <div className="mb-6 motion-safe:animate-fade-in">
            <div className="flex flex-col items-center justify-between gap-4 rounded-3xl border border-white/20 bg-[linear-gradient(to_right,var(--alert-from),var(--alert-via),var(--alert-to))] p-4 text-white shadow-raised sm:flex-row sm:p-5">
              <div className="flex items-center gap-3.5">
                <span className="flex size-11 shrink-0 animate-bounce items-center justify-center rounded-2xl bg-white/20 backdrop-blur-md">
                  <BellRing className="size-6" aria-hidden />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold tracking-wide sm:text-base">{t("shell.newOrder", { ref: alert.order_ref })}</span>
                    <span className="animate-pulse rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-(--alert-from)">{t("shell.justPlaced")}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-white/90">
                    <strong>{customerLabel(t, alert)}</strong> · {orderTypeLabel(t, alert)} · {t("shell.alertTotal")} <strong>{formatINR(Number(alert.total))}</strong>
                  </p>
                </div>
              </div>
              <div className="flex w-full items-center justify-end gap-2.5 sm:w-auto">
                <Link
                  href="/admin/orders"
                  onClick={dismissAlert}
                  className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-(--alert-from) shadow transition hover:bg-white/90 active:scale-95"
                >
                  {t("shell.openOrders")}
                </Link>
                <button type="button" onClick={dismissAlert} aria-label={t("shell.dismissAlert")} className="rounded-xl p-2 text-white/80 transition hover:bg-white/10 hover:text-white">
                  <X className="size-5" aria-hidden />
                </button>
              </div>
            </div>
          </div>
        )}
        {showMfaNudge && (
          <div className="mb-6 flex flex-col gap-2 rounded-2xl border border-warning/40 bg-warning-soft p-4 text-sm text-warning-ink sm:flex-row sm:items-center sm:justify-between">
            <p>
              <strong>{t("shell.mfaTitle")}</strong> {t("shell.mfaBody")}
            </p>
            <div className="flex shrink-0 gap-2">
              <Link href="/admin/security" className="rounded-xl bg-surface px-3 py-1.5 text-xs font-bold text-ink shadow-card">
                {t("shell.mfaSetUp")}
              </Link>
              <button type="button" onClick={() => setMfaNudgeHidden(true)} className="rounded-xl px-2 py-1.5 text-xs font-semibold hover:bg-black/5">
                {t("shell.mfaLater")}
              </button>
            </div>
          </div>
        )}
        {children}
      </main>
    </div>
    </IdleLock>
  );
}
