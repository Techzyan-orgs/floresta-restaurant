"use client";

import { inputClass } from "@/components/admin/ui";
import { RANGE_LABEL, type CustomRange, type RangePreset } from "@/lib/admin/dateRange";
import { useT } from "@/lib/i18n/I18nProvider";
import { istDateKey } from "@/lib/admin/types";
import { cn } from "@shared/lib/format";

/** Preset dropdown plus "from / to" date boxes when "Custom dates…" is picked (Orders and Analytics). */
export function DateRangePicker({
  presets,
  value,
  onChange,
  custom,
  onCustomChange,
}: {
  presets: RangePreset[];
  value: RangePreset;
  onChange: (v: RangePreset) => void;
  custom: CustomRange;
  onCustomChange: (v: CustomRange) => void;
}) {
  const today = istDateKey(new Date());
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select value={value} onChange={(e) => onChange(e.target.value as RangePreset)} aria-label={t("range.label")} className={cn(inputClass, "w-auto")}>
        {presets.map((p) => (
          <option key={p} value={p}>
            {t.dyn(`range.${p}`, RANGE_LABEL[p])}
          </option>
        ))}
      </select>
      {value === "custom" && (
        <>
          <input
            type="date"
            value={custom.from}
            max={custom.to || today}
            onChange={(e) => onCustomChange({ ...custom, from: e.target.value })}
            aria-label={t("range.fromDate")}
            className={cn(inputClass, "w-auto")}
          />
          <span className="text-xs text-ink-subtle">{t("range.to")}</span>
          <input
            type="date"
            value={custom.to}
            min={custom.from || undefined}
            max={today}
            onChange={(e) => onCustomChange({ ...custom, to: e.target.value })}
            aria-label={t("range.toDate")}
            className={cn(inputClass, "w-auto")}
          />
        </>
      )}
    </div>
  );
}
