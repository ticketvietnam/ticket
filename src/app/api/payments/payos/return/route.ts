import { connection } from "next/server";
import { appUrl } from "@/lib/payments";

/** Trình duyệt quay về từ payOS (không có chữ ký). Tiền chỉ được ghi nhận qua webhook. */
export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const code = url.searchParams.get("o") ?? "";
  const token = url.searchParams.get("t") ?? "";
  const pay = url.searchParams.get("cancel") === "1" || url.searchParams.get("cancel") === "true" ? "cancelled" : "pending";
  return Response.redirect(new URL(`/ve-may-bay/don/${encodeURIComponent(code)}?t=${encodeURIComponent(token)}&pay=${pay}`, appUrl()), 303);
}
