import { connection } from "next/server";
import { markPaid } from "@/lib/booking/orders";
import { vnpayConfig, vnpaySucceeded, vnpayVerify } from "@/lib/payments/vnpay";

const reply = (RspCode: string, Message: string) => Response.json({ RspCode, Message });

/**
 * IPN của VNPay (máy chủ VNPay gọi). Đây là nguồn duy nhất xác nhận thanh toán VNPay.
 * Mã trả lời theo tài liệu: 00 đã ghi nhận, 01 không có đơn, 02 đã xác nhận trước đó,
 * 04 sai số tiền, 97 sai chữ ký, 99 lỗi khác.
 */
export async function GET(request: Request) {
  await connection();
  const cfg = vnpayConfig();
  const params = Object.fromEntries(new URL(request.url).searchParams);
  if (!cfg || !vnpayVerify(params, cfg.hashSecret)) return reply("97", "Invalid signature");
  const seq = Number(params.vnp_TxnRef);
  const amount = Number(params.vnp_Amount) / 100;
  if (!Number.isInteger(seq)) return reply("01", "Order not found");
  try {
    if (!vnpaySucceeded(params)) {
      // Giao dịch thất bại/khách hủy: chỉ cần xác nhận đã nhận thông báo.
      return reply("00", "Confirm Success");
    }
    const r = await markPaid(seq, amount, params.vnp_TransactionNo ?? null, params);
    if (r === "not_found") return reply("01", "Order not found");
    if (r === "amount_mismatch") return reply("04", "invalid amount");
    if (r === "already") return reply("02", "Order already confirmed");
    return reply("00", "Confirm Success");
  } catch (err) {
    console.error("[vnpay ipn]", err);
    return reply("99", "Unknown error");
  }
}
