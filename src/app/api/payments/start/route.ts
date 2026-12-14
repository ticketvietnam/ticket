import { connection } from "next/server";
import { z } from "zod";
import { createPayment, hashAccess, markPaid, paymentDeadline } from "@/lib/booking/orders";
import { db } from "@/lib/db";
import { appUrl, providersFor } from "@/lib/payments";
import { payosConfig, payosCreateLink } from "@/lib/payments/payos";
import { vnpayConfig, vnpayPaymentUrl } from "@/lib/payments/vnpay";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

const allow = createRateLimiter(10, 10 * 60_000);
const body = z.object({
  code: z.string().min(4).max(20),
  token: z.string().min(10).max(64),
  provider: z.enum(["vnpay", "payos", "mock"]),
});

/** Tạo link thanh toán cho đơn đang giữ chỗ. Trả { url } để trình duyệt chuyển tới cổng. */
export async function POST(request: Request) {
  await connection();
  const ip = clientIp(request.headers);
  if (!allow(ip)) return Response.json({ error: "Thao tác quá nhanh, vui lòng đợi ít phút." }, { status: 429 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Yêu cầu không hợp lệ." }, { status: 400 });
  const { code, token, provider } = parsed.data;

  const order = await db().flightOrder.findUnique({ where: { code } });
  if (!order || hashAccess(token) !== order.accessHash) {
    return Response.json({ error: "Không tìm thấy đơn." }, { status: 404 });
  }
  if (!(await providersFor(order)).includes(provider)) {
    return Response.json({ error: "Cách thanh toán này chưa mở." }, { status: 403 });
  }

  let payment;
  try {
    payment = await createPayment(order.id, provider);
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Không tạo được thanh toán." }, { status: 409 });
  }
  const back = `?o=${encodeURIComponent(code)}&t=${encodeURIComponent(token)}`;
  const orderUrl = `/ve-may-bay/don/${code}?t=${encodeURIComponent(token)}`;
  const now = new Date();
  const deadline = paymentDeadline(order.holdExpiresAt, now);

  try {
    if (provider === "mock") {
      await markPaid(payment.seq, payment.amount, `MOCK${payment.seq}`, { mock: true });
      return Response.json({ url: `${orderUrl}&pay=success` });
    }
    if (provider === "vnpay") {
      const url = vnpayPaymentUrl(vnpayConfig()!, {
        txnRef: String(payment.seq),
        amount: payment.amount,
        orderInfo: `Thanh toan don ${order.code}`,
        returnUrl: `${appUrl()}/api/payments/vnpay/return${back}`,
        ipAddr: ip,
        createdAt: now,
        expiresAt: deadline,
      });
      return Response.json({ url });
    }
    const link = await payosCreateLink(payosConfig()!, {
      orderCode: payment.seq,
      amount: payment.amount,
      description: order.code,
      returnUrl: `${appUrl()}/api/payments/payos/return${back}`,
      cancelUrl: `${appUrl()}/api/payments/payos/return${back}&cancel=1`,
      expiredAt: deadline,
      buyerName: order.contactName,
      buyerEmail: order.contactEmail,
      buyerPhone: order.contactPhone,
    });
    await db().payment.update({ where: { id: payment.id }, data: { providerTxnId: link.paymentLinkId } });
    return Response.json({ url: link.checkoutUrl });
  } catch (err) {
    await db().payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
    console.error(`[payment] ${order.code} ${provider}:`, err);
    return Response.json({ error: "Không kết nối được cổng thanh toán, vui lòng thử lại." }, { status: 502 });
  }
}
