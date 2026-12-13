import { z } from "zod";
import { ORDER_WITH_ITEMS, type OrderRow } from "@/lib/admin/types";
import { buildSacSummary } from "@/lib/admin/reports";
import { adminGet } from "@/lib/server/adminRoute";
import { cafeId } from "@/lib/server/config";
import { fetchAll } from "@/lib/server/fetchAll";
import { tryRpc } from "@/lib/server/rpc";
import { DateKey } from "@/lib/server/schemas";

const Input = z.strictObject({ from: DateKey, to: DateKey });
type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

const istDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));

/**
 * SAC-wise summary (GSTR-1 Table 12) of the tax invoices dated in the period (managers;
 * whole restaurant, like the GST summary). Invoice date = when the number was issued.
 * The database picks the invoices and adds up each bill per SAC code in one call
 * (api.sac_invoices_v1); with an older database the bills are read here as before.
 */
export const GET = adminGet({ input: Input, role: "manager" }, async ({ db, input }) => {
  const id = cafeId();
  const one = await tryRpc<{ invoices: OrderRow[] | null }>(db, "sac_invoices_v1", { p_cafe_id: id, p_from: input.from, p_to: input.to });
  if (one.ok) return { from: input.from, to: input.to, truncated: false, ...buildSacSummary(one.data.invoices ?? []) };
  // A day either side, then exact India-time dates below
  const lo = new Date(new Date(`${input.from}T00:00:00+05:30`).getTime() - 86_400_000).toISOString();
  const hi = new Date(new Date(`${input.to}T00:00:00+05:30`).getTime() + 2 * 86_400_000).toISOString();
  // JSON-path filters: a plain view of the query builder (its full types recurse too deep here)
  type Q = {
    not(c: string, op: string, v: unknown): Q;
    is(c: string, v: null): Q;
    gte(c: string, v: string): Q;
    lt(c: string, v: string): Q;
    order(c: string): Q;
    range(a: number, b: number): Page<OrderRow>;
  };
  const base = () => (db.from("orders").select(ORDER_WITH_ITEMS).eq("cafe_id", id) as unknown as Q).not("attributes->>invoice_no", "is", null);
  const page = (withDate: boolean) => (s: number, e: number) =>
    (withDate
      ? base().not("attributes->>invoice_at", "is", null).gte("attributes->>invoice_at", lo).lt("attributes->>invoice_at", hi)
      : base().is("attributes->>invoice_at", null).gte("created_at", lo).lt("created_at", hi)
    ).order("created_at").order("id").range(s, e);
  const [a, b] = await Promise.all([fetchAll<OrderRow>(page(true), 20000, "invoices"), fetchAll<OrderRow>(page(false), 20000, "invoices")]);
  const inPeriod = [...a.rows, ...b.rows].filter((o) => {
    const d = istDay(o.attributes?.invoice_at ?? o.created_at);
    return d >= input.from && d <= input.to;
  });
  return { from: input.from, to: input.to, truncated: a.truncated || b.truncated, ...buildSacSummary(inPeriod) };
});
