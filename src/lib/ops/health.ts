import { db } from "@/lib/db";
import { raiseAlert } from "./alerts";

/** Khóa AppSetting worker ghi mỗi lần chạy heartbeat. */
export const HEARTBEAT_KEY = "ops.worker.heartbeat";
/** Worker chạy heartbeat 5 phút/lần; quá 15 phút không thấy coi như worker đã dừng. */
export const WORKER_STALE_MS = 15 * 60_000;

/** Worker: ghi nhịp tim vào cơ sở dữ liệu để /api/health biết worker còn chạy. */
export async function recordHeartbeat(now = new Date()): Promise<void> {
  const value = now.toISOString();
  await db().appSetting.upsert({
    where: { key: HEARTBEAT_KEY },
    create: { key: HEARTBEAT_KEY, value, updatedBy: "worker" },
    update: { value, updatedBy: "worker" },
  });
}

export type WorkerState = { ok: boolean; lastBeat: string | null; ageSec: number | null };

export async function workerState(now = new Date()): Promise<WorkerState> {
  const row = await db().appSetting.findUnique({ where: { key: HEARTBEAT_KEY } });
  return judgeHeartbeat(row?.value ?? null, now);
}

export function judgeHeartbeat(value: string | null, now = new Date()): WorkerState {
  const at = value ? Date.parse(value) : NaN;
  if (!Number.isFinite(at)) return { ok: false, lastBeat: null, ageSec: null };
  const age = now.getTime() - at;
  return { ok: age <= WORKER_STALE_MS, lastBeat: new Date(at).toISOString(), ageSec: Math.max(0, Math.round(age / 1000)) };
}

/** Rút gọn lỗi máy chủ thành một dòng, bỏ chuỗi giống token/email để không lộ dữ liệu qua Telegram. */
export function scrubError(message: string): string {
  return message
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "<email>")
    .replace(/\b[A-Za-z0-9_-]{24,}\b/g, "<token>")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

/** Bỏ query string (có thể chứa token đơn hàng) khỏi đường dẫn. */
export function scrubPath(path: string): string {
  return path.split("?")[0].slice(0, 200);
}

/**
 * Gọi từ instrumentation.onRequestError: xếp một cảnh báo Telegram cho lỗi máy chủ.
 * Mỗi (tuyến, mã lỗi) chỉ báo một lần mỗi giờ để không dội tin nhắn.
 */
export async function reportServerError(
  err: unknown,
  req: { path: string; method: string },
  ctx: { routePath: string; routeType: string },
  now = new Date(),
): Promise<void> {
  const message = err instanceof Error ? err.message : String(err);
  const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : "";
  const hour = now.toISOString().slice(0, 13);
  const key = `err:${ctx.routePath}:${digest || scrubError(message).slice(0, 60)}:${hour}`;
  await raiseAlert(
    key,
    `🛑 Lỗi máy chủ (${ctx.routeType}) ${req.method} ${scrubPath(req.path)}\n${scrubError(message)}${digest ? `\ndigest ${digest}` : ""}`,
  );
}
