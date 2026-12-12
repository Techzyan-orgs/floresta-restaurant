/**
 * Operational alerts, importable from anywhere on the server (route handlers,
 * the proxy, instrumentation). Deliberately not "server-only": that guard can't be
 * loaded outside React Server environments. Nothing here is NEXT_PUBLIC_, so the
 * webhook URL never reaches a browser bundle.
 */

const lastSent = new Map<string, number>();
const OPS_ALERT_COOLDOWN_MS = 10 * 60_000;

/**
 * Operational alert: one structured log line always; a webhook post at most
 * once per 10 minutes per event per server instance. Never throws.
 */
export async function opsAlert(event: string, details: Record<string, unknown> = {}): Promise<void> {
  console.error(JSON.stringify({ level: "error", source: "floresta", event, at: new Date().toISOString(), ...details }));
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return;
  const now = Date.now();
  if (now - (lastSent.get(event) ?? 0) < OPS_ALERT_COOLDOWN_MS) return;
  lastSent.set(event, now);
  const text = `⚠️ Floresta website: ${event}\n${JSON.stringify(details).slice(0, 1500)}`;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, content: text }),
      signal: AbortSignal.timeout(5000),
    });
  } catch (err) {
    console.error("[notify] alert webhook failed:", err instanceof Error ? err.message : err);
  }
}
