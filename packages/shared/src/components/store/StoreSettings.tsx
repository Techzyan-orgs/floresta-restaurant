"use client";

import { createContext, useContext, type ReactNode } from "react";
import { site } from "@shared/config/site";
import { closurePhase, reopensLabel } from "@shared/lib/closure";
import { getOpenStatus, type OpenStatus } from "@shared/lib/hours";
import type { StorefrontSettings } from "@shared/lib/branchSettings";

const StoreSettingsContext = createContext<StorefrontSettings | null>(null);

/** Outlet settings from the database (hours, manual status, closure, services) for client components. */
export function StoreSettingsProvider({ settings, children }: { settings: StorefrontSettings; children: ReactNode }) {
  return <StoreSettingsContext.Provider value={settings}>{children}</StoreSettingsContext.Provider>;
}

export function useStoreSettings(): StorefrontSettings {
  const ctx = useContext(StoreSettingsContext);
  if (!ctx) throw new Error("useStoreSettings must be used inside <StoreSettingsProvider>");
  return ctx;
}

/**
 * Open/closed status: a closure notice closes the cafe only on its dates (same rule
 * as the database, lib/closure.ts), then the admin's manual override, then the hours.
 */
export function computeStatus(settings: StorefrontSettings, now: Date): OpenStatus {
  const schedule = getOpenStatus(settings.hours, site.timezone, now);
  if (closurePhase(settings.closure, now, site.timezone) === "closed") {
    const reopens = reopensLabel(settings.closure);
    return { ...schedule, state: "closed", label: "Closed", detail: reopens ? `reopens ${reopens}` : "temporarily" };
  }
  if (settings.manualStatus === "closed") {
    return { ...schedule, state: "closed", label: "Closed", detail: settings.manualNote ?? "for now" };
  }
  if (settings.manualStatus === "open") {
    return { ...schedule, state: "open", label: "Open now", detail: settings.manualNote ?? "" };
  }
  return schedule;
}
