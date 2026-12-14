import { flagOn } from "@/lib/flag-store";
import { FLAGS } from "@/lib/flags";
import { payosConfig } from "./payos";
import { vnpayConfig } from "./vnpay";

export type Provider = "vnpay" | "payos" | "mock";

export const PROVIDER_LABEL: Record<Provider, string> = {
  vnpay: "Thẻ ATM, Visa/Master, QR (VNPay)",
  payos: "Chuyển khoản qua mã VietQR (payOS)",
  mock: "Cổng thanh toán thử (dữ liệu mẫu, không mất tiền)",
};

/** Cổng thật đã cấu hình khóa. */
export function configuredProviders(): Provider[] {
  const list: Provider[] = [];
  if (vnpayConfig()) list.push("vnpay");
  if (payosConfig()) list.push("payos");
  return list;
}

/**
 * Cổng khách được dùng cho một đơn.
 * - Đơn thật: khi công tắc payment.live tắt, chỉ đơn nội bộ (đặt bằng tài khoản quản trị) được
 *   thanh toán, để thử với sandbox hoặc số tiền nhỏ.
 * - Đơn dữ liệu mẫu: luôn có cổng thanh toán thử. Cổng thật chỉ hiện cho đơn nội bộ khi payment.live
 *   tắt (đang thử khóa sandbox), để khách không bao giờ trả tiền thật cho chỗ không có thật.
 */
export async function providersFor(order: { isInternal: boolean; mode?: string }): Promise<Provider[]> {
  const live = await flagOn(FLAGS.paymentLive);
  if (order.mode === "mock") return [...(order.isInternal && !live ? configuredProviders() : []), "mock"];
  if (order.isInternal || live) return configuredProviders();
  return [];
}

export { appUrl } from "@/lib/app-url";
