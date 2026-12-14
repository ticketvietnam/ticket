import { describe, expect, it } from "vitest";
import {
  cancelRequestByCustomer,
  completeRequest,
  createRequest,
  giveUpIssue,
  orderByAccess,
  quoteRequest,
  recordRefund,
  rejectRequest,
  respondQuote,
} from "@/lib/booking/aftersales";
import { createPayment, issueOrder, markPaid, type IssueGate } from "@/lib/booking/orders";
import { db } from "@/lib/db";
import { heldOrder } from "./helpers";

const gate: IssueGate = { flagOn: true, dailyLimit: 5, maxAmount: 10_000_000, issuedToday: 0 };

async function issuedOrder(email?: string) {
  const o = await heldOrder(email);
  const p = await createPayment(o.id, "vnpay");
  await markPaid(p.seq, p.amount, "T", {});
  await issueOrder(o.id, gate);
  return db().flightOrder.findUniqueOrThrow({ where: { id: o.id } }).then((x) => ({ ...x, token: o.token }));
}

describe("đổi, hoàn vé", () => {
  it("mã truy cập sai thì không thấy đơn", async () => {
    const o = await heldOrder();
    expect(await orderByAccess(o.code, o.token)).not.toBeNull();
    expect(await orderByAccess(o.code, "sai")).toBeNull();
  });

  it("hoàn vé đủ vòng: yêu cầu → báo phí → khách đồng ý → ghi nhận hoàn → REFUNDED", async () => {
    const o = await issuedOrder();
    const req = await createRequest(o.id, "REFUND", "Tôi bận, muốn hoàn vé");
    await expect(createRequest(o.id, "CHANGE", "Đổi ngày khác")).rejects.toThrow(/chưa xử lý xong/);

    const amount = await quoteRequest(req.id, { airlineAmount: o.totalAmount, airlineFee: 300_000, serviceFee: 50_000 }, "", "nv@vidu.vn");
    expect(amount).toBe(o.totalAmount - 350_000);
    await expect(recordRefund({ orderId: o.id, requestId: req.id, amount, method: "bank", reference: "FT1", by: "chu" })).rejects.toThrow(
      /chưa được khách đồng ý/,
    );

    await respondQuote(o.id, req.id, true);
    await recordRefund({ orderId: o.id, requestId: req.id, amount, method: "bank", reference: "FT1", by: "chu" });

    const done = await db().flightOrder.findUniqueOrThrow({ where: { id: o.id }, include: { emails: true, serviceRequests: true } });
    expect(done.status).toBe("REFUNDED");
    expect(done.refundedAmount).toBe(amount);
    expect(done.serviceRequests[0].status).toBe("DONE");
    const kinds = done.emails.map((e) => e.kind);
    expect(kinds.filter((k) => k.startsWith("req:")).length).toBe(2);
    expect(kinds.some((k) => k.startsWith("refund:"))).toBe(true);
    expect(await db().alert.count()).toBeGreaterThanOrEqual(2);
  });

  it("không hoàn quá số tiền đã thu, kể cả hai lần ghi đồng thời", async () => {
    const o = await heldOrder();
    const p = await createPayment(o.id, "payos");
    await db().flightOrder.update({ where: { id: o.id }, data: { holdExpiresAt: new Date(Date.now() + 60_000) } });
    const { expireHolds } = await import("@/lib/booking/orders");
    await expireHolds();
    await markPaid(p.seq, p.amount, "LATE", {});
    const half = Math.ceil(o.totalAmount / 2) + 1;
    const results = await Promise.allSettled([
      recordRefund({ orderId: o.id, amount: half, method: "bank", reference: "A", by: "chu" }),
      recordRefund({ orderId: o.id, amount: half, method: "bank", reference: "B", by: "chu" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const after = await db().flightOrder.findUniqueOrThrow({ where: { id: o.id } });
    expect(after.refundedAmount).toBe(half);
    expect(after.status).toBe("REFUNDED");
  });

  it("đổi vé: báo phí, khách từ chối thì đóng; gửi lại và hoàn tất", async () => {
    const o = await issuedOrder();
    const r1 = await createRequest(o.id, "CHANGE", "Đổi sang ngày 20");
    await quoteRequest(r1.id, { airlineAmount: 200_000, airlineFee: 350_000, serviceFee: 50_000 }, "Chuyến 20/3 08:00", "nv");
    await respondQuote(o.id, r1.id, false);
    expect((await db().serviceRequest.findUniqueOrThrow({ where: { id: r1.id } })).status).toBe("CANCELLED");

    const r2 = await createRequest(o.id, "CHANGE", "Đổi sang ngày 21");
    await expect(completeRequest(r2.id, "xong", "nv")).rejects.toThrow(/chưa được khách đồng ý/);
    await quoteRequest(r2.id, { airlineAmount: 0, airlineFee: 350_000, serviceFee: 0 }, "", "nv");
    await respondQuote(o.id, r2.id, true);
    await completeRequest(r2.id, "Số vé mới 123", "nv");
    expect((await db().serviceRequest.findUniqueOrThrow({ where: { id: r2.id } })).status).toBe("DONE");
    expect((await db().flightOrder.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("ISSUED");
  });

  it("báo phí quá 24 giờ thì khách không đồng ý được", async () => {
    const o = await issuedOrder();
    const r = await createRequest(o.id, "REFUND", "Hoàn giúp tôi");
    await quoteRequest(r.id, { airlineAmount: 100_000, airlineFee: 0, serviceFee: 0 }, "", "nv", new Date(Date.now() - 25 * 3_600_000));
    await expect(respondQuote(o.id, r.id, true)).rejects.toThrow(/quá 24 giờ/);
  });

  it("khách hủy yêu cầu đang mở; nhân viên từ chối phải có lý do", async () => {
    const o = await issuedOrder();
    const r = await createRequest(o.id, "CORRECTION", "Sai chính tả tên");
    await expect(rejectRequest(r.id, " ", "nv")).rejects.toThrow(/lý do/);
    await cancelRequestByCustomer(o.id, r.id);
    await expect(cancelRequestByCustomer(o.id, r.id)).rejects.toThrow();
  });

  it("đơn chưa xuất vé không nhận yêu cầu hoàn", async () => {
    const o = await heldOrder();
    await expect(createRequest(o.id, "REFUND", "Hoàn giúp")).rejects.toThrow(/không nhận/);
  });

  it("xuất vé lỗi → chuyển hoàn tiền → REFUNDED", async () => {
    const o = await heldOrder("xuatve-loi@vidu.vn");
    const p = await createPayment(o.id, "vnpay");
    await markPaid(p.seq, p.amount, "T", {});
    await issueOrder(o.id, gate);
    await giveUpIssue(o.id, "chu");
    expect((await db().flightOrder.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("REFUND_NEEDED");
    await recordRefund({ orderId: o.id, amount: p.amount, method: "vnpay", reference: "R1", by: "chu" });
    expect((await db().flightOrder.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("REFUNDED");
  });
});
