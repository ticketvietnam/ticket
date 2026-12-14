import { connection } from "next/server";
import { markPaid } from "@/lib/booking/orders";
import { payosConfig, payosVerify } from "@/lib/payments/payos";

/**
 * Webhook payOS: kiểm chữ ký của data rồi ghi nhận tiền. Luôn trả 2xx khi chữ ký đúng
 * (kể cả đơn không tồn tại, ví dụ khi payOS gửi thử lúc xác nhận URL webhook).
 */
export async function POST(request: Request) {
  await connection();
  const cfg = payosConfig();
  const body = (await request.json().catch(() => null)) as {
    code?: string;
    success?: boolean;
    data?: Record<string, unknown>;
    signature?: string;
  } | null;
  if (!cfg || !body?.data || !body.signature || !payosVerify(body.data, body.signature, cfg.checksumKey)) {
    return Response.json({ error: "invalid signature" }, { status: 400 });
  }
  const d = body.data;
  if (body.code === "00" && d.code === "00") {
    const r = await markPaid(Number(d.orderCode), Number(d.amount), String(d.reference ?? d.paymentLinkId ?? ""), body);
    if (r !== "paid" && r !== "already") console.warn(`[payos webhook] orderCode ${d.orderCode}: ${r}`);
  }
  return Response.json({ success: true });
}
