import { connection } from "next/server";
import { db } from "@/lib/db";
import { workerState } from "@/lib/ops/health";

/**
 * Dùng cho bước triển khai và UptimeRobot.
 * - /api/health: 200 khi app và cơ sở dữ liệu chạy (bước triển khai dùng cái này).
 * - /api/health?worker=1: thêm điều kiện worker còn nhịp tim trong 15 phút (UptimeRobot dùng cái này).
 */
export async function GET(req: Request) {
  await connection();
  const strict = new URL(req.url).searchParams.get("worker") === "1";
  const started = Date.now();
  try {
    await db().$queryRaw`SELECT 1`;
  } catch {
    return Response.json({ status: "error", db: "unreachable" }, { status: 503 });
  }
  const dbMs = Date.now() - started;
  const worker = await workerState();
  if (strict && !worker.ok) return Response.json({ status: "error", dbMs, worker }, { status: 503 });
  return Response.json({ status: "ok", dbMs, worker });
}
