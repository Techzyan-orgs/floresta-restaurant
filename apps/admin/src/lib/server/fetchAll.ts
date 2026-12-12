import "server-only";
import { fromDbError } from "./errors";

type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

/**
 * Reads every row of a query in pages of 500 (Supabase's API caps one response at its
 * "Max rows" setting without an error). `query(from, to)` must apply a stable order and
 * .range(from, to). Same behaviour the portal had in the browser, now on the server.
 */
export async function fetchAll<T>(query: (from: number, to: number) => Page<T>, max: number, context: string): Promise<{ rows: T[]; truncated: boolean }> {
  const pageSize = 500;
  const rows: T[] = [];
  for (let from = 0; from < max; from += pageSize) {
    const { data, error } = await query(from, Math.min(from + pageSize, max) - 1);
    if (error) throw fromDbError(error, context);
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}
