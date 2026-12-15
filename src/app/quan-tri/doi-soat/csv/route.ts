import { connection } from "next/server";
import { can } from "@/lib/admin/roles";
import { currentAdmin } from "@/lib/auth";
import { dayRangeVN, paymentsOfDay, toCsv } from "@/lib/ops/reconcile";

export async function GET(req: Request): Promise<Response> {
  await connection();
  const admin = await currentAdmin();
  if (!admin || admin.mustChangePassword) return new Response("Chưa đăng nhập", { status: 401 });
  if (!can(admin, "finance")) return new Response("Không đủ quyền.", { status: 403 });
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
