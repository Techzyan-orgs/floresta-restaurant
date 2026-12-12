import "server-only";
import { opsAlert } from "@shared/lib/opsAlert";

/**
 * Out-of-band alerts, so nothing depends on an admin browser tab being open.
 *
 * New-order alerts go to every configured channel:
 *   WhatsApp Cloud API  WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, CAFE_ALERT_WHATSAPP
 *                       (+ WHATSAPP_ORDER_TEMPLATE for delivery outside the 24-hour window:
 *                       {{1}} order ref, {{2}} total). WHATSAPP_GRAPH_VERSION, default v23.0.
 *   Telegram bot        TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (free, instant, no template approval)
 *
 * Operational alerts (failed orders, database fallbacks, failed order alerts)
 * are logged as one JSON line and, when ALERT_WEBHOOK_URL is set, posted to it
 * (Slack, Google Chat and Discord incoming webhooks all accept the body below).
 *
 * Failures are logged and never affect the order.
 */

export interface OrderAlert {
  ref: string;
  total: number;
  type: string;
  customer: string;
  lines: number;
}

const TYPE_LABEL: Record<string, string> = { delivery: "Delivery", takeaway: "Takeaway", "dine-in": "Dine-in" };

function whatsappConfigured() {
  return !!(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.CAFE_ALERT_WHATSAPP);
}
function telegramConfigured() {
  return !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

/** True when at least one out-of-band order alert channel is set up. */
export function orderAlertsConfigured(): boolean {
  return whatsappConfigured() || telegramConfigured();
}

async function sendWhatsApp(order: OrderAlert): Promise<void> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN!;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
  const to = process.env.CAFE_ALERT_WHATSAPP!;
  const version = process.env.WHATSAPP_GRAPH_VERSION || "v23.0";
  const template = process.env.WHATSAPP_ORDER_TEMPLATE;
  const body = template
    ? {
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: template,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "en" },
          components: [{ type: "body", parameters: [{ type: "text", text: order.ref }, { type: "text", text: `₹${order.total}` }] }],
        },
      }
    : {
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { body: orderText(order) },
      };

  const res = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`WhatsApp ${res.status}: ${(await res.text().catch(() => "")).slice(0, 300)}`);
}

async function sendTelegram(text: string): Promise<void> {
  const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text, disable_web_page_preview: true }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Telegram ${res.status}: ${(await res.text().catch(() => "")).slice(0, 300)}`);
}

function orderText(order: OrderAlert): string {
  return (
    `🛎️ New order ${order.ref}: ${order.lines} item(s), ₹${order.total}, ${TYPE_LABEL[order.type] ?? order.type}, ` +
    `for ${order.customer.slice(0, 40)}. Open the admin portal to accept it.`
  );
}

/** New-order alert to every configured channel. Never throws. */
export async function notifyCafeOfOrder(order: OrderAlert): Promise<void> {
  if (!orderAlertsConfigured()) {
    console.warn("[notify] No order alert channel is configured (WhatsApp or Telegram); order", order.ref, "is only visible in the admin portal.");
    return;
  }
  const jobs: Promise<void>[] = [];
  if (whatsappConfigured()) jobs.push(sendWhatsApp(order));
  if (telegramConfigured()) jobs.push(sendTelegram(orderText(order)));
  const results = await Promise.allSettled(jobs);
  const failures = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failures.length) {
    await opsAlert("order_alert_failed", {
      order: order.ref,
      errors: failures.map((f) => (f.reason instanceof Error ? f.reason.message : String(f.reason))),
      allChannelsFailed: failures.length === jobs.length,
    });
  }
}

export { opsAlert } from "@shared/lib/opsAlert";
