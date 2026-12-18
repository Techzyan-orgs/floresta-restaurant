"use client";

import { AlertTriangle, CheckCircle2, Loader2, X } from "lucide-react";
import { useEffect, type ComponentProps, type ReactNode } from "react";
import { cn } from "@shared/lib/format";
import { useT } from "@/lib/i18n/I18nProvider";
import { apiMessage } from "@/lib/i18n/labels";
import { activeTranslator } from "@/lib/i18n/translate";

/** Small admin-only building blocks on top of the storefront tokens (DESIGN_SYSTEM). */

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-semibold text-ink sm:text-[1.75rem]">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-ink-muted">{description}</p>}
      </div>
      {/* Buttons keep their natural width (a long description no longer squeezes them onto two lines) */}
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2 whitespace-nowrap">{actions}</div>}
    </div>
  );
}

export function Card({ className, children, ...props }: ComponentProps<"section">) {
  return (
    <section className={cn("rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5", className)} {...props}>
      {children}
    </section>
  );
}

export function CardTitle({ children, icon, action }: { children: ReactNode; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 font-display text-[15px] font-semibold text-ink">
        {icon}
        {children}
      </h2>
      {action}
    </div>
  );
}

export const inputClass =
  "w-full rounded-xl border border-field-line bg-field px-3 py-2 text-sm text-ink placeholder:text-ink-subtle " +
  "focus:border-brand focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:opacity-60";

export function Field({ label, hint, htmlFor, children, className }: { label: string; hint?: string; htmlFor?: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1 block text-xs font-semibold text-ink-muted">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-[11px] text-ink-subtle">{hint}</p>}
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled, size = "md" }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; size?: "sm" | "md" }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex shrink-0 items-center rounded-full transition disabled:opacity-50",
        size === "md" ? "h-6 w-11" : "h-5 w-9",
        checked ? "bg-brand" : "bg-line-strong"
      )}
    >
      <span
        className={cn(
          "inline-block rounded-full bg-white shadow transition",
          size === "md" ? "size-5" : "size-4",
          checked ? (size === "md" ? "translate-x-5.5" : "translate-x-4.5") : "translate-x-0.5"
        )}
      />
    </button>
  );
}

/** onClose adds a × button that dismisses the message */
export function Notice({ tone, children, onClose }: { tone: "success" | "error" | "info"; children: ReactNode; onClose?: () => void }) {
  const Icon = tone === "success" ? CheckCircle2 : AlertTriangle;
  const t = useT();
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2 rounded-xl border p-3 text-sm",
        tone === "success" && "border-success/30 bg-success-soft text-success-ink",
        tone === "error" && "border-danger/30 bg-danger-soft text-danger-ink",
        tone === "info" && "border-info/30 bg-info-soft text-info-ink"
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label={t("common.dismiss")} className="-m-1 shrink-0 rounded-lg p-1 opacity-80 transition hover:bg-black/10 hover:opacity-100">
          <X className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-4 animate-spin", className)} aria-hidden />;
}

export function Loading({ label }: { label?: string }) {
  const t = useT();
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-muted">
      <Spinner /> {label ?? t("common.loading")}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-surface/60 px-6 py-14 text-center">
      <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-soft-ink">{icon}</div>
      <h3 className="font-display text-base font-semibold text-ink">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-sm text-ink-muted">{children}</p>}
    </div>
  );
}

export function StatCard({ label, value, hint, icon, tone = "brand" }: { label: string; value: ReactNode; hint?: string; icon: ReactNode; tone?: "brand" | "accent" | "danger" | "info" }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-card">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-ink-muted">{label}</span>
        <span
          className={cn(
            "flex size-9 items-center justify-center rounded-xl",
            tone === "brand" && "bg-brand-soft text-brand-soft-ink",
            tone === "accent" && "bg-accent-soft text-accent-soft-ink",
            tone === "danger" && "bg-danger-soft text-danger-ink",
            tone === "info" && "bg-info-soft text-info-ink"
          )}
        >
          {icon}
        </span>
      </div>
      <div className="mt-2 font-sans text-2xl font-bold tabular-nums text-ink">{value}</div>
      {hint && <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

/** Shown on pages that only managers/owners can edit (RLS rejects staff writes anyway). */
export function ManagerOnly() {
  const t = useT();
  return <Notice tone="info">{t("common.managerOnly")}</Notice>;
}

/** Turns a Supabase/PostgREST error into a short message for staff, in the portal's language. */
export function errorText(err: unknown): string {
  const t = activeTranslator();
  const msg = err instanceof Error ? err.message : typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message) : String(err);
  if (/row-level security|permission denied/i.test(msg)) return t("error.permission");
  if (/violates foreign key/i.test(msg)) return t("error.inUse");
  if (/duplicate key/i.test(msg)) return t("error.duplicate");
  if (/violates check constraint/i.test(msg)) return t("error.notAllowed");
  return msg ? apiMessage(t, msg) : t("error.generic");
}

/**
 * Runs an async loader when it (or `version`) changes. The loader sets state
 * only after its awaits, so it is scheduled as a callback rather than called
 * synchronously inside the effect body.
 */
export function useLoader(load: () => Promise<unknown>, version: unknown = 0) {
  useEffect(() => {
    const id = setTimeout(() => void load(), 0);
    return () => clearTimeout(id);
  }, [load, version]);
}
