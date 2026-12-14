import { db } from "@/lib/db";
import { ANOMALY_LABEL, loadAnomalies } from "./reconcile";

const MAX_ATTEMPTS = 5;

export type Notifier = (text: string) => Promise<void>;

/** Gửi Telegram khi có TELEGRAM_BOT_TOKEN và TELEGRAM_CHAT_ID; không có thì null (chỉ ghi log). */
export function telegramNotifier(fetchFn: typeof fetch = fetch): Notifier | null {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return null;
  return async (text) => {
    const res = await fetchFn(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
    // Không đưa URL (chứa token) vào thông báo lỗi.
    if (!res.ok || !data?.ok) throw new Error(`Telegram HTTP ${res.status}: ${data?.description ?? ""}`.trim());
  };
}

/** Xếp một cảnh báo; cùng key chỉ báo một lần. */
export async function raiseAlert(key: string, message: string): Promise<void> {
  await db().alert.createMany({ data: [{ key, message }], skipDuplicates: true });
}

/** Worker: tìm đơn bất thường, xếp cảnh báo mới và gửi các cảnh báo đang chờ. */
export async function checkAndAlert(notify: Notifier | null = telegramNotifier(), now = new Date()): Promise<number> {
  await queueAnomalyAlerts(now);
  return sendPendingAlerts(notify);
}

/** Xếp cảnh báo cho mọi đơn bất thường (mỗi đơn, loại một lần), chưa gửi. */
export async function queueAnomalyAlerts(now = new Date()): Promise<void> {
  for (const a of await loadAnomalies(now)) {
    await raiseAlert(`${a.orderId}:${a.type}`, `⚠️ ${ANOMALY_LABEL[a.type]}: đơn ${a.code}${a.detail ? `\n${a.detail}` : ""}`);
  }
}

export async function sendPendingAlerts(notify: Notifier | null): Promise<number> {
  const pending = await db().alert.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "asc" }, take: 20 });
  let sent = 0;
  for (const a of pending) {
    if (!notify) {
      console.warn(`[alert] ${a.message.replace(/\n/g, " | ")}`);
      await db().alert.update({ where: { id: a.id }, data: { status: "LOGGED" } });
      continue;
    }
    try {
      await notify(a.message);
      await db().alert.update({ where: { id: a.id }, data: { status: "SENT", sentAt: new Date(), lastError: null } });
      sent++;
    } catch (err) {
      const attempts = a.attempts + 1;
      await db().alert.update({
        where: { id: a.id },
        data: {
          attempts,
          status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
          lastError: (err instanceof Error ? err.message : String(err)).slice(0, 500),
        },
      });
    }
  }
  return sent;
}
