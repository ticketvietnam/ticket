import { flagOn } from "@/lib/flag-store";
import { FLAGS } from "@/lib/flags";
import { tripotaMode } from "@/lib/tripota";
import { payosConfig } from "./payos";
import { vnpayConfig } from "./vnpay";

export type Provider = "vnpay" | "payos" | "mock";

export const PROVIDER_LABEL: Record<Provider, string> = {
  vnpay: "Thẻ ATM, Visa/Master, QR (VNPay)",
  payos: "Chuyển khoản qua mã VietQR (payOS)",
  mock: "Thanh toán thử (dữ liệu mẫu)",
};

/** Cổng đã cấu hình. "mock" chỉ có khi Tripota đang chạy dữ liệu mẫu. */
export function configuredProviders(): Provider[] {
  const list: Provider[] = [];
  if (vnpayConfig()) list.push("vnpay");
  if (payosConfig()) list.push("payos");
  if (tripotaMode() === "mock") list.push("mock");
  return list;
}

/**
 * Cổng khách được dùng cho một đơn. Khi công tắc payment.live tắt, chỉ đơn nội bộ
 * (đặt bằng tài khoản quản trị) được thanh toán, để thử với sandbox hoặc số tiền nhỏ.
 */
export async function providersFor(order: { isInternal: boolean }): Promise<Provider[]> {
  const list = configuredProviders();
  if (order.isInternal || (await flagOn(FLAGS.paymentLive))) return list;
  return list.filter((p) => p === "mock");
}

export function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
