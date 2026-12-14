import { describe, expect, it } from "vitest";
import { createPayment, expireHolds, issueOrder, markPaid, type IssueGate } from "@/lib/booking/orders";
import { db } from "@/lib/db";
import { heldOrder } from "./helpers";

const openGate: IssueGate = { flagOn: true, dailyLimit: 5, maxAmount: 10_000_000, issuedToday: 0 };

describe("luồng tiền trên PostgreSQL", () => {
  it("giữ chỗ → thanh toán → xuất vé, kèm email từng bước", async () => {
    const order = await heldOrder();
    expect(order.status).toBe("HELD");
    expect(order.bookingCode).toMatch(/^[A-Z0-9]{6}$/);

    const p = await createPayment(order.id, "vnpay");
    expect(p.amount).toBe(order.totalAmount);
    expect(await markPaid(p.seq, p.amount, "VNP123", { ok: 1 })).toBe("paid");

    expect(await issueOrder(order.id, openGate)).toBe("issued");
    const done = await db().flightOrder.findUniqueOrThrow({ where: { id: order.id }, include: { emails: true } });
    expect(done.status).toBe("ISSUED");
    expect(done.paidAmount).toBe(order.totalAmount);
    expect((done.tickets as unknown[]).length).toBe(1);
    expect(done.emails.map((e) => e.kind).sort()).toEqual(["hold", "issued", "paid"]);
  });

  it("IPN gửi lại không ghi tiền hai lần", async () => {
    const order = await heldOrder();
    const p = await createPayment(order.id, "vnpay");
    expect(await markPaid(p.seq, p.amount, "T1", {})).toBe("paid");
    expect(await markPaid(p.seq, p.amount, "T1", {})).toBe("already");
    const emails = await db().emailOutbox.count({ where: { orderId: order.id, kind: "paid" } });
    expect(emails).toBe(1);
  });

  it("IPN đồng thời: đúng một lần ghi nhận", async () => {
    const order = await heldOrder();
    const p = await createPayment(order.id, "payos");
    const results = await Promise.all(Array.from({ length: 5 }, () => markPaid(p.seq, p.amount, "T", {})));
    expect(results.filter((r) => r === "paid")).toHaveLength(1);
    expect(results.filter((r) => r !== "paid").every((r) => r === "already")).toBe(true);
  });

  it("sai số tiền: không ghi nhận, có cảnh báo", async () => {
    const order = await heldOrder();
    const p = await createPayment(order.id, "vnpay");
    expect(await markPaid(p.seq, p.amount - 1000, "T", {})).toBe("amount_mismatch");
    expect((await db().payment.findUniqueOrThrow({ where: { id: p.id } })).status).toBe("PENDING");
    expect((await db().flightOrder.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("HELD");
    expect(await db().alert.count({ where: { key: `payment:${p.seq}:amount` } })).toBe(1);
  });

  it("không có giao dịch: not_found", async () => {
    expect(await markPaid(999_999, 1000, null, {})).toBe("not_found");
  });

  it("tiền về sau khi chỗ đã hết hạn: chuyển REFUND_NEEDED và báo khách", async () => {
    const order = await heldOrder();
    const p = await createPayment(order.id, "payos");
    await db().flightOrder.update({ where: { id: order.id }, data: { holdExpiresAt: new Date(Date.now() + 60_000) } });
    expect(await expireHolds()).toBe(1);
    expect(await markPaid(p.seq, p.amount, "LATE", {})).toBe("refund_needed");
    const o = await db().flightOrder.findUniqueOrThrow({ where: { id: order.id }, include: { emails: true } });
    expect(o.status).toBe("REFUND_NEEDED");
    expect(o.emails.some((e) => e.kind === "refund")).toBe(true);
  });

  it("trả hai lần bằng hai giao dịch: đơn giữ PAID, ghi lỗi để hoàn khoản thừa", async () => {
    const order = await heldOrder();
    const a = await createPayment(order.id, "vnpay");
    const b = await createPayment(order.id, "payos");
    expect(await markPaid(a.seq, a.amount, "A", {})).toBe("paid");
    expect(await markPaid(b.seq, b.amount, "B", {})).toBe("refund_needed");
    const o = await db().flightOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(o.status).toBe("PAID");
    expect(o.lastError).toContain("cần hoàn tiền");
  });

  it("không tạo thanh toán khi chỗ sắp hết hạn", async () => {
    const order = await heldOrder();
    await db().flightOrder.update({ where: { id: order.id }, data: { holdExpiresAt: new Date(Date.now() + 10 * 60_000) } });
    await expect(createPayment(order.id, "vnpay")).rejects.toThrow(/sắp hết hạn/);
  });

  it("hai worker cùng xuất một đơn: chỉ một lần gọi xuất vé", async () => {
    const order = await heldOrder();
    const p = await createPayment(order.id, "vnpay");
    await markPaid(p.seq, p.amount, "T", {});
    const r = await Promise.all([issueOrder(order.id, openGate), issueOrder(order.id, openGate), issueOrder(order.id, openGate)]);
    expect(r.filter((x) => x === "issued")).toHaveLength(1);
  });

  it("kịch bản lỗi xuất vé của dữ liệu mẫu: đơn ở ISSUE_FAILED, không mất tiền đã nhận", async () => {
    const order = await heldOrder("xuatve-loi@vidu.vn");
    const p = await createPayment(order.id, "vnpay");
    await markPaid(p.seq, p.amount, "T", {});
    expect(await issueOrder(order.id, openGate)).toBe("failed");
    const o = await db().flightOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(o.status).toBe("ISSUE_FAILED");
    expect(o.paidAmount).toBe(order.totalAmount);
  });
});
