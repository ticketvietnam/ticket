import { describe, expect, it } from "vitest";
import { recheckUncertainIssues } from "@/lib/booking/issue";
import { closeStuckHold, createPayment, EXPIRE_GRACE_MS, expireHolds, holdQuotaBlocker, issueOrder, markPaid, refreshHold, type IssueGate } from "@/lib/booking/orders";
import { db } from "@/lib/db";
import { loadAnomalies } from "@/lib/ops/reconcile";
import { heldOrder } from "./helpers";

const openGate: IssueGate = { flagOn: true, dailyLimit: 5, maxAmount: 10_000_000, issuedToday: 0 };
const ago = (ms: number) => new Date(Date.now() - ms);

async function paidOrder(email: string) {
  const order = await heldOrder(email);
  const p = await createPayment(order.id, "vnpay");
  await markPaid(p.seq, p.amount, "T", {});
  return order;
}

async function kinds(orderId: string) {
  return (await db().emailOutbox.findMany({ where: { orderId } })).map((e) => e.kind).sort();
}

describe("tự phục hồi luồng vé", () => {
  it("xuất vé chưa rõ: báo khách vé đang xử lý, worker soát lại thấy đã xuất thì ghi nhận vé và gửi vé", async () => {
    const order = await paidOrder("xuatve-chuaro@vidu.vn");
    expect(await issueOrder(order.id, openGate)).toBe("unknown");
    expect(await kinds(order.id)).toContain("issue-delay");

    // Chưa đủ 5 phút: chưa soát.
    expect(await recheckUncertainIssues()).toBe(0);
    await db().flightOrder.update({ where: { id: order.id }, data: { updatedAt: ago(6 * 60_000) } });
    expect(await recheckUncertainIssues()).toBe(1);
    const o = await db().flightOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(o.status).toBe("ISSUED");
    expect((o.tickets as unknown[]).length).toBe(1);
    expect(await kinds(order.id)).toContain("issued");
  });

  it("worker soát lại không tự xuất lại khi hãng báo chưa xuất; nhân viên bấm Kiểm tra thì về PAID", async () => {
    const order = await paidOrder("khach-chuaxuat@vidu.vn");
    await db().flightOrder.update({ where: { id: order.id }, data: { status: "ISSUING", issuedAt: ago(11 * 60_000) } });
    expect(await recheckUncertainIssues()).toBe(0);
    let o = await db().flightOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(o.status).toBe("ISSUING");
    expect(o.lastError).toMatch(/chưa xuất vé/);

    expect(await refreshHold(order.id)).toBe("paid");
    o = await db().flightOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(o.status).toBe("PAID");
  });

  it("đơn kẹt ở bước giữ chỗ: báo đối soát và không chặn khách đặt lại sau 10 phút", async () => {
    const a = await heldOrder("ket@vidu.vn");
    const b = await heldOrder("ket@vidu.vn");
    await db().flightOrder.updateMany({ where: { id: { in: [a.id, b.id] } }, data: { status: "HOLD_PENDING", createdAt: ago(2 * 60_000) } });
    expect(await holdQuotaBlocker("ket@vidu.vn", "0900000002")).toMatch(/2 chỗ giữ/);
    expect((await loadAnomalies()).some((x) => x.orderId === a.id)).toBe(false);

    await db().flightOrder.updateMany({ where: { id: { in: [a.id, b.id] } }, data: { createdAt: ago(11 * 60_000) } });
    expect(await holdQuotaBlocker("ket@vidu.vn", "0900000002")).toBeNull();
    const found = (await loadAnomalies()).filter((x) => x.orderId === a.id).map((x) => x.type);
    expect(found).toEqual(["HOLD_PENDING_STUCK"]);

    // Nhân viên kiểm tra trên Tripota rồi đóng đơn: hết báo.
    expect(await closeStuckHold(a.id, "nv@vidu.vn")).toBe(true);
    expect((await db().flightOrder.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("HOLD_FAILED");
    expect((await loadAnomalies()).some((x) => x.orderId === a.id)).toBe(false);
    // Đơn đang giữ chỗ bình thường không đóng được.
    const c = await heldOrder("ket2@vidu.vn");
    expect(await closeStuckHold(c.id, "nv@vidu.vn")).toBe(false);
  });

  it("hết hạn giữ chỗ: hủy và báo khách", async () => {
    const order = await heldOrder("hethan@vidu.vn");
    await db().flightOrder.update({ where: { id: order.id }, data: { holdExpiresAt: ago(-5 * 60_000) } });
    expect(await expireHolds()).toBeGreaterThanOrEqual(1);
    const o = await db().flightOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(o.status).toBe("EXPIRED");
    const mail = await db().emailOutbox.findFirstOrThrow({ where: { orderId: order.id, kind: "expired" } });
    expect(mail.subject).toMatch(/hết hạn giữ chỗ/);
  });

  it("hủy trên hãng lỗi mãi: quá hạn giữ 1 giờ thì ghi hết hạn, không thử lại vô hạn", async () => {
    const order = await heldOrder("huyloi@vidu.vn");
    // Mã đặt chỗ không có trên hãng mẫu để lệnh hủy lỗi.
    await db().flightOrder.update({ where: { id: order.id }, data: { bookingCode: "LOI", system: "KHONGCO", mode: "live", holdExpiresAt: ago(10 * 60_000) } });
    await expireHolds();
    expect((await db().flightOrder.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("HELD");

    await db().flightOrder.update({ where: { id: order.id }, data: { holdExpiresAt: ago(EXPIRE_GRACE_MS + 60_000) } });
    await expireHolds();
    const o = await db().flightOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(o.status).toBe("EXPIRED");
    expect(o.lastError).toMatch(/hủy trên hãng lỗi/);
  });
});
