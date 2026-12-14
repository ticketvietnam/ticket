import { connection } from "next/server";
import { db } from "@/lib/db";

/** Dùng cho bước triển khai và UptimeRobot: 200 khi app và cơ sở dữ liệu đều chạy. */
export async function GET() {
  await connection();
  const started = Date.now();
  try {
    await db().$queryRaw`SELECT 1`;
    return Response.json({ status: "ok", dbMs: Date.now() - started });
  } catch {
    return Response.json({ status: "error", db: "unreachable" }, { status: 503 });
  }
}
