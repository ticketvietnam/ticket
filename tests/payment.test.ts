import { describe, expect, it } from "vitest";
import { issueBlocker, paymentDeadline } from "@/lib/booking/orders";
import { payosCreateSignature, payosDataString, payosVerify } from "@/lib/payments/payos";
import { vnpayPaymentUrl, vnpaySign, vnpaySignData, vnpayTime, vnpayVerify } from "@/lib/payments/vnpay";
import { startOfTodayVN } from "@/lib/settings";
import { createHmac } from "node:crypto";

describe("VNPay", () => {
  const cfg = { tmnCode: "TESTCODE", hashSecret: "SECRET", payUrl: "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html" };

  it("sắp theo tên, mã hóa khoảng trắng thành +, bỏ vnp_SecureHash", () => {
    expect(vnpaySignData({ vnp_OrderInfo: "Thanh toan don A", vnp_Amount: "100", vnp_SecureHash: "x" })).toBe(
      "vnp_Amount=100&vnp_OrderInfo=Thanh+toan+don+A",
    );
  });

  it("giờ GMT+7 dạng yyyyMMddHHmmss", () => {
    expect(vnpayTime(new Date("2026-12-14T10:05:09Z"))).toBe("20261214170509");
  });

  it("link thanh toán ký đúng và kiểm lại được; số tiền nhân 100", () => {
    const url = new URL(
      vnpayPaymentUrl(cfg, {
        txnRef: "12",
        amount: 1_040_000,
        orderInfo: "Thanh toán đơn TVN1!",
        returnUrl: "https://ticket.example/api/payments/vnpay/return?o=TVN1&t=abc",
        ipAddr: "1.2.3.4",
        createdAt: new Date("2026-12-14T10:00:00Z"),
        expiresAt: new Date("2026-12-14T10:15:00Z"),
      }),
    );
    const params = Object.fromEntries(url.searchParams);
    expect(params.vnp_Amount).toBe("104000000");
    expect(params.vnp_OrderInfo).toBe("Thanh toan don TVN1");
    expect(vnpayVerify(params, cfg.hashSecret)).toBe(true);
    expect(vnpayVerify({ ...params, vnp_Amount: "1" }, cfg.hashSecret)).toBe(false);
  });

  it("chữ ký HMAC-SHA512 khớp cách tính tay", () => {
    const p = { vnp_B: "2", vnp_A: "1 2" };
    expect(vnpaySign(p, "k")).toBe(createHmac("sha512", "k").update("vnp_A=1+2&vnp_B=2").digest("hex"));
  });
});

describe("payOS", () => {
  it("chuỗi ký sắp theo key, null thành rỗng", () => {
    expect(payosDataString({ orderCode: 5, amount: 1000, description: "TVN", counterAccountName: null })).toBe(
      "amount=1000&counterAccountName=&description=TVN&orderCode=5",
    );
  });
  it("kiểm chữ ký webhook", () => {
    const data = { orderCode: 5, amount: 1000, code: "00" };
    const sig = createHmac("sha256", "ck").update("amount=1000&code=00&orderCode=5").digest("hex");
    expect(payosVerify(data, sig, "ck")).toBe(true);
    expect(payosVerify({ ...data, amount: 1 }, sig, "ck")).toBe(false);
  });
  it("chữ ký tạo link theo thứ tự tài liệu", () => {
    const p = { amount: 1000, cancelUrl: "c", description: "d", orderCode: 1, returnUrl: "r" };
    expect(payosCreateSignature(p, "ck")).toBe(
      createHmac("sha256", "ck").update("amount=1000&cancelUrl=c&description=d&orderCode=1&returnUrl=r").digest("hex"),
    );
  });
});

describe("hạn mức và hạn thanh toán", () => {
  const gate = { flagOn: true, dailyLimit: 2, maxAmount: 5_000_000, issuedToday: 0 };
  it("công tắc tắt thì không xuất, kể cả đã duyệt", () => {
    expect(issueBlocker({ totalAmount: 1, issueApprovedBy: "a@b" }, { ...gate, flagOn: false })).toMatch(/tắt/);
  });
  it("vượt số đơn hoặc giá trị thì chờ duyệt tay, duyệt rồi thì được", () => {
    expect(issueBlocker({ totalAmount: 1, issueApprovedBy: null }, { ...gate, issuedToday: 2 })).toMatch(/duyệt tay/);
    expect(issueBlocker({ totalAmount: 6_000_000, issueApprovedBy: null }, gate)).toMatch(/duyệt tay/);
    expect(issueBlocker({ totalAmount: 6_000_000, issueApprovedBy: "owner@x" }, gate)).toBeNull();
    expect(issueBlocker({ totalAmount: 1_000_000, issueApprovedBy: null }, gate)).toBeNull();
  });
  it("link thanh toán tối đa 15 phút và kết thúc trước hạn giữ chỗ 20 phút", () => {
    const now = new Date("2026-12-14T10:00:00Z");
    expect(paymentDeadline(new Date("2026-12-14T13:00:00Z"), now).toISOString()).toBe("2026-12-14T10:15:00.000Z");
    expect(paymentDeadline(new Date("2026-12-14T10:30:00Z"), now).toISOString()).toBe("2026-12-14T10:10:00.000Z");
  });
  it("đầu ngày theo giờ Việt Nam", () => {
    expect(startOfTodayVN(new Date("2026-12-14T18:00:00Z")).toISOString()).toBe("2026-12-14T17:00:00.000Z");
  });
});
