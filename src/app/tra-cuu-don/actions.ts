"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

export type LookupState = { error?: string; ok?: string };

// Chặn dò mã đơn: 5 lần / 10 phút mỗi IP.
const limit = createRateLimiter(5, 10 * 60_000);

/** Tra cứu đơn bằng mã đơn + email người liên hệ, đúng thì chuyển tới trang đơn. */
export async function lookupOrder(_: LookupState, form: FormData): Promise<LookupState> {
  if (!limit(clientIp(await headers()))) return { error: "Tra cứu quá nhiều lần, vui lòng thử lại sau 10 phút." };
  const code = String(form.get("code") ?? "").trim().toUpperCase().replace(/\s+/g, "");
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!/^TVN[A-Z0-9]{6}$/.test(code) || !email) return { error: "Nhập mã đơn dạng TVNxxxxxx và email đã dùng khi đặt." };
  const order = await db().flightOrder.findUnique({ where: { code }, select: { code: true, contactEmail: true, accessToken: true } });
  // Cùng một thông báo cho mọi trường hợp sai, để không dò được mã đơn nào tồn tại.
  if (!order || order.contactEmail.toLowerCase() !== email || !order.accessToken) {
    return { error: "Không tìm thấy đơn khớp mã và email. Kiểm tra lại email xác nhận đặt chỗ." };
  }
  redirect(`/ve-may-bay/don/${order.code}?t=${encodeURIComponent(order.accessToken)}`);
}
