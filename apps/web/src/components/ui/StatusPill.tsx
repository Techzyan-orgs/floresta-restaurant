"use client";

import { computeStatus, useStoreSettings } from "@shared/components/store/StoreSettings";
import type { OpenStatus } from "@shared/lib/hours";
import { cn } from "@shared/lib/format";
import { useMinuteClock } from "@/lib/useMinuteClock";

const dotClass: Record<OpenStatus["state"], string> = {
  open: "bg-success motion-safe:animate-pulse-3",
  "closing-soon": "bg-warning",
  closed: "bg-danger",
};

/**
 * Open / closed pill (DESIGN_SYSTEM §9.10). The time is only known in the
 * browser, so the server renders a neutral placeholder of the same size.
 */
export function StatusPill({ className, plain = false }: { className?: string; plain?: boolean }) {
  const settings = useStoreSettings();
  const minute = useMinuteClock();
  const status = minute === null ? null : computeStatus(settings, new Date(minute * 60_000));

  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-xs font-semibold text-ink",
        !plain && "rounded-full border border-line bg-surface/80 px-3 py-1 backdrop-blur-sm",
        className
      )}
    >
      <span aria-hidden className={cn("size-2 rounded-full", status ? dotClass[status.state] : "bg-line-strong")} />
      {status ? (
        <>
          {status.label}
          {status.detail && <span className="font-normal text-ink-subtle">· {status.detail}</span>}
        </>
      ) : (
        <span className="font-normal text-ink-subtle">Checking hours…</span>
      )}
    </span>
  );
}
