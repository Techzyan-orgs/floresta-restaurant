"use client";

import { History } from "lucide-react";
import { inputClass } from "@/components/admin/ui";

/** How far back an order may be entered (the database allows 30 days, 1.27.0) */
export const BACKDATE_DAYS = 30;

/** "YYYY-MM-DDTHH:mm" in the device's time, for <input type="datetime-local"> */
export function localInputValue(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export interface Backdate {
  on: boolean;
  /** datetime-local value */
  at: string;
}

export const noBackdate = (): Backdate => ({ on: false, at: localInputValue(new Date(Date.now() - 60 * 60 * 1000)) });

/**
 * The time to send as ordered_at, or an error to show. Off = undefined (an ordinary order).
 */
export function backdateValue(b: Backdate): { ok: true; iso?: string } | { ok: false; error: string } {
  if (!b.on) return { ok: true };
  const t = new Date(b.at);
  if (!b.at || Number.isNaN(t.getTime())) return { ok: false, error: "Enter the date and time the order was taken." };
  if (t.getTime() > Date.now() + 60_000) return { ok: false, error: "The order time can't be in the future." };
  if (t.getTime() < Date.now() - BACKDATE_DAYS * 86_400_000) return { ok: false, error: `An order can be entered for at most ${BACKDATE_DAYS} days back.` };
  return { ok: true, iso: t.toISOString() };
}

/**
 * "Order taken earlier" (managers and owners): the order is filed under the time it
 * happened; the time it was entered is kept too.
 */
export function BackdateField({ value, onChange, note }: { value: Backdate; onChange: (b: Backdate) => void; note?: string }) {
  const now = new Date();
  return (
    <div className="rounded-xl border border-line bg-surface p-2.5">
      <label className="flex cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          checked={value.on}
          onChange={(e) => onChange({ ...value, on: e.target.checked })}
          className="mt-0.5 size-4 accent-[var(--color-brand)]"
        />
        <span className="text-xs">
          <span className="flex items-center gap-1 font-semibold text-ink">
            <History className="size-3.5" aria-hidden /> Order taken earlier
          </span>
          <span className="text-ink-subtle">
            For an order you&apos;re entering late. It&apos;s filed under the time below; the time you enter it is kept too.
          </span>
        </span>
      </label>
      {value.on && (
        <div className="mt-2">
          <input
            type="datetime-local"
            value={value.at}
            min={localInputValue(new Date(now.getTime() - BACKDATE_DAYS * 86_400_000))}
            max={localInputValue(now)}
            onChange={(e) => onChange({ ...value, at: e.target.value })}
            aria-label="When the order was taken"
            className={inputClass}
          />
          {note && <p className="mt-1 text-[11px] text-ink-subtle">{note}</p>}
        </div>
      )}
    </div>
  );
}
