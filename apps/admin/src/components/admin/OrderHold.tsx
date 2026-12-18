"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { Notice, errorText } from "@/components/admin/ui";
import { useT } from "@/lib/i18n/I18nProvider";
import { activeTranslator } from "@/lib/i18n/translate";
import { ApiError, apiPost } from "@/lib/api";
import type { OrderRow } from "@/lib/admin/types";

/**
 * "In use" hold for a window that changes an order (migration 0027): opening it holds
 * the order for this member, so nobody else can change it meanwhile; the hold is
 * renewed every minute and released when the window closes (or expires by itself
 * after 2 minutes if the browser goes away). If someone else holds the order, or it
 * changed since the list was loaded, the window says so and stays read-only.
 * Before migration 0027 (billing.holds off) nothing is held and nothing is blocked.
 */

export type HoldPurpose = "payment" | "bill" | "credit_note";
export type HoldState =
  | { kind: "off" }
  | { kind: "pending" }
  | { kind: "held" }
  | { kind: "blocked"; message: string }
  | { kind: "changed"; message: string }
  | { kind: "error"; message: string };

const RENEW_MS = 60_000;

export function useOrderHold(order: OrderRow | null, purpose: HoldPurpose, onChanged?: () => void) {
  const { billing } = useAdmin();
  const enabled = billing.holds && !!order;
  const [state, setState] = useState<HoldState>({ kind: "off" });
  const orderId = order?.id ?? null;
  const version = order?.version;
  // The version the window was opened with; later renewals don't check it (our own changes bump it)
  const openedWith = useRef<number | undefined>(undefined);
  const changedRef = useRef(onChanged);
  useEffect(() => {
    changedRef.current = onChanged;
  });

  const claim = useCallback(
    async (opts: { first?: boolean; takeOver?: boolean } = {}) => {
      if (!orderId) return;
      try {
        await apiPost("orders/hold", {
          orderId,
          purpose,
          ...(opts.first && openedWith.current != null ? { version: openedWith.current } : {}),
          ...(opts.takeOver ? { takeOver: true } : {}),
        });
        setState({ kind: "held" });
      } catch (err) {
        const code = err instanceof ApiError ? err.code : "";
        const message = err instanceof Error ? errorText(err) : activeTranslator()("hold.cantOpen");
        if (code === "ORDER_IN_USE") setState({ kind: "blocked", message });
        else if (code === "ORDER_CHANGED") {
          setState({ kind: "changed", message });
          changedRef.current?.();
        } else setState({ kind: "error", message });
      }
    },
    [orderId, purpose]
  );

  useEffect(() => {
    if (!enabled || !orderId) return;
    openedWith.current = version;
    const start = setTimeout(() => {
      setState({ kind: "pending" });
      void claim({ first: true });
    }, 0);
    const renew = setInterval(() => void claim(), RENEW_MS);
    return () => {
      clearTimeout(start);
      clearInterval(renew);
      setState({ kind: "off" });
      void apiPost("orders/release", { orderId }).catch(() => undefined);
    };
    // Re-hold only when another order opens, not when this one's version moves
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, orderId, claim]);

  return {
    state,
    /** Actions may go ahead: held, or holds not in use yet */
    ready: !enabled || state.kind === "held",
    takeOver: () => claim({ takeOver: true }),
  };
}

/** What a held window shows when it can't be used (nothing when all is well) */
export function OrderHoldNotice({ hold }: { hold: ReturnType<typeof useOrderHold> }) {
  const { isManager } = useAdmin();
  const t = useT();
  const s = hold.state;
  if (s.kind === "pending") return <p className="text-xs text-ink-subtle">{t("hold.opening")}</p>;
  if (s.kind === "blocked")
    return (
      <Notice tone="info">
        {s.message}
        {isManager && (
          <button type="button" onClick={() => void hold.takeOver()} className="ml-2 font-bold underline">
            {t("hold.takeOver")}
          </button>
        )}
      </Notice>
    );
  if (s.kind === "changed" || s.kind === "error") return <Notice tone="error">{s.message} {t("hold.reopen")}</Notice>;
  return null;
}
