"use server";

import { redirect } from "next/navigation";
import { hashAccess, markPaid } from "@/lib/booking/orders";
import { db } from "@/lib/db";

/**
 * Kết quả từ cổng thanh toán thử. Chỉ chạy cho đơn dữ liệu mẫu (mode=mock) và
 * giao dịch provider=mock, nên không bao giờ đánh dấu đã trả cho đơn thật.
 */
export async function mockPaymentResult(form: FormData): Promise<void> {
  const seq = Number(form.get("p"));
  const code = String(form.get("o") ?? "");
  const token = String(form.get("t") ?? "");
  const outcome = String(form.get("ketqua") ?? "");
  const back = (pay: string) => `/ve-may-bay/don/${encodeURIComponent(code)}?t=${encodeURIComponent(token)}&pay=${pay}`;

  const payment = Number.isInteger(seq)
    ? await db().payment.findUnique({ where: { seq }, include: { order: true } })
    : null;
  if (
    !payment ||
    payment.provider !== "mock" ||
    payment.order.mode !== "mock" ||
    payment.order.code !== code ||
    hashAccess(token) !== payment.order.accessHash
  ) {
    redirect(back("invalid"));
  }
  if (payment.status !== "PENDING") redirect(back(payment.status === "PAID" ? "success" : "failed"));

  if (outcome === "thanh-cong") {
    await markPaid(payment.seq, payment.amount, `MOCK${payment.seq}`, { mock: true });
    redirect(back("success"));
  }
  await db().payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
  redirect(back(outcome === "huy" ? "cancelled" : "failed"));
}
