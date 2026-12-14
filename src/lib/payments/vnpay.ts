import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * VNPay PAY 2.1.0. Theo tài liệu sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html:
 * sắp xếp tham số theo tên, mã hóa URL (khoảng trắng thành "+"), nối key=value bằng "&",
 * ký HMAC-SHA512 bằng vnp_HashSecret.
 */
export const VNPAY_SANDBOX_URL = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";

export type VnpayConfig = { tmnCode: string; hashSecret: string; payUrl: string };

export function vnpayConfig(): VnpayConfig | null {
  const e = process.env;
  if (!e.VNPAY_TMN_CODE || !e.VNPAY_HASH_SECRET) return null;
  return { tmnCode: e.VNPAY_TMN_CODE, hashSecret: e.VNPAY_HASH_SECRET, payUrl: e.VNPAY_PAY_URL || VNPAY_SANDBOX_URL };
}

function encode(v: string): string {
  return encodeURIComponent(v).replace(/%20/g, "+");
}

export function vnpaySignData(params: Record<string, string>): string {
  return Object.keys(params)
    .filter((k) => k !== "vnp_SecureHash" && k !== "vnp_SecureHashType" && params[k] !== "" && params[k] != null)
    .sort()
    .map((k) => `${encode(k)}=${encode(params[k])}`)
    .join("&");
}

export function vnpaySign(params: Record<string, string>, secret: string): string {
  return createHmac("sha512", secret).update(vnpaySignData(params), "utf8").digest("hex");
}

export function vnpayVerify(params: Record<string, string>, secret: string): boolean {
  const given = (params.vnp_SecureHash ?? "").toLowerCase();
  const expected = vnpaySign(params, secret);
  return given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** yyyyMMddHHmmss theo giờ Việt Nam (GMT+7). */
export function vnpayTime(d: Date): string {
  return new Date(d.getTime() + 7 * 3_600_000).toISOString().replace(/[-T:]/g, "").slice(0, 14);
}

export function vnpayPaymentUrl(
  cfg: VnpayConfig,
  p: { txnRef: string; amount: number; orderInfo: string; returnUrl: string; ipAddr: string; createdAt: Date; expiresAt: Date },
): string {
  const params: Record<string, string> = {
    vnp_Version: "2.1.0",
    vnp_Command: "pay",
    vnp_TmnCode: cfg.tmnCode,
    vnp_Amount: String(Math.round(p.amount) * 100),
    vnp_CurrCode: "VND",
    vnp_TxnRef: p.txnRef,
    // Không dấu, không ký tự đặc biệt.
    vnp_OrderInfo: p.orderInfo
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .replace(/[^A-Za-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().slice(0, 255),
    vnp_OrderType: "other",
    vnp_Locale: "vn",
    vnp_ReturnUrl: p.returnUrl,
    vnp_IpAddr: p.ipAddr === "unknown" ? "127.0.0.1" : p.ipAddr,
    vnp_CreateDate: vnpayTime(p.createdAt),
    vnp_ExpireDate: vnpayTime(p.expiresAt),
  };
  const hash = vnpaySign(params, cfg.hashSecret);
  return `${cfg.payUrl}?${vnpaySignData(params)}&vnp_SecureHash=${hash}`;
}

/** Thành công khi cả mã phản hồi và trạng thái giao dịch đều là "00". */
export function vnpaySucceeded(params: Record<string, string>): boolean {
  return params.vnp_ResponseCode === "00" && (params.vnp_TransactionStatus ?? "00") === "00";
}
