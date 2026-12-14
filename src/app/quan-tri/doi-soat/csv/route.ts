import { connection } from "next/server";
import { currentAdmin } from "@/lib/auth";
import { dayRangeVN, paymentsOfDay, toCsv } from "@/lib/ops/reconcile";

export async function GET(req: Request): Promise<Response> {
  await connection();
  if (!(await currentAdmin())) return new Response("Chưa đăng nhập", { status: 401 });
  const day = new URL(req.url).searchParams.get("d") ?? "";
  try {
    dayRangeVN(day);
  } catch {
    return new Response("Ngày không hợp lệ", { status: 400 });
  }
  return new Response(toCsv(await paymentsOfDay(day)), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="doi-soat-${day}.csv"`,
      "cache-control": "no-store",
    },
  });
}
