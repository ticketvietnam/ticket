import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createPayment, markPaid } from "@/lib/booking/orders";
import { loadAngles } from "@/lib/ops/angles";
import { lastDays, loadDashboard, recordSearch } from "@/lib/ops/stats";
import { heldOrder } from "./helpers";

describe("bảng số liệu", () => {
  it("đếm lượt tìm theo ngày và tuyến", async () => {
    await recordSearch("han", "sgn", true);
    await recordSearch("HAN", "SGN", false);
    await recordSearch("SGN", "PQC", true);
    const rows = await db().searchDaily.findMany({ orderBy: { route: "asc" } });
    expect(rows.map((r) => [r.route, r.count, r.found])).toEqual([
      ["HAN-SGN", 2, 1],
      ["SGN-PQC", 1, 1],
    ]);
  });

  it("doanh thu, phễu, trạng thái, tuyến, kênh; loại đơn nội bộ", async () => {
    await recordSearch("HAN", "SGN", true);
    const a = await heldOrder("a@vidu.vn");
    const b = await heldOrder("b@vidu.vn");
    const pay = await createPayment(a.id, "mock");
    await markPaid(pay.seq, pay.amount, "txn-1", {});
    await db().refund.create({ data: { orderId: a.id, amount: 100_000, method: "bank", reference: "r1", createdBy: "chu" } });
    await db().flightOrder.update({ where: { id: b.id }, data: { isInternal: true } });

    const s = await loadDashboard(lastDays(7));
    expect(s.orders).toBe(1);
    expect(s.paidOrders).toBe(1);
    expect(s.revenue).toBe(pay.amount);
    expect(s.refunded).toBe(100_000);
    expect(s.avgOrder).toBe(pay.amount);
    expect(s.searches).toBe(1);
    expect(s.topRoutes[0]).toMatchObject({ route: "HAN-SGN", orders: 1, revenue: pay.amount });
    expect(s.providers).toEqual([{ provider: "mock", count: 1, amount: pay.amount }]);
    expect(s.series).toHaveLength(7);
    expect(s.series.at(-1)).toMatchObject({ orders: 1, paid: 1, revenue: pay.amount, searches: 1 });

    const all = await loadDashboard(lastDays(7), true);
    expect(all.orders).toBe(2);
    expect(all.statuses.reduce((n, r) => n + r.count, 0)).toBe(2);
  });

  it("ba góc: tìm (khứ hồi, số khách), giữ chỗ, xuất vé có lãi gộp", async () => {
    await recordSearch("HAN", "SGN", true, { roundTrip: true, pax: 3 });
    await recordSearch("HAN", "SGN", true, { pax: 1 });
    const a = await heldOrder("a@vidu.vn");
    await heldOrder("b@vidu.vn");
    await db().flightOrder.update({
      where: { id: a.id },
      data: { status: "ISSUED", issuedAt: new Date(), serviceFee: 50_000, tickets: [{ passengerType: "ADT", ticketNumber: "1" }] },
    });
    // Đơn test là dữ liệu mẫu nhưng không nội bộ: góc số liệu tính theo isInternal như tổng quan.
    const s = await loadAngles(lastDays(7));
    expect(s.search).toMatchObject({ total: 2, roundTrip: 1, pax: 4, domestic: 2 });
    expect(s.hold).toMatchObject({ orders: 2, tickets: 2 });
    expect(s.hold.statuses.find((r) => r.key === "ISSUED")?.count).toBe(1);
    expect(s.issue).toMatchObject({ orders: 1, tickets: 1, fee: 50_000 });
    expect(s.issue.scopes[0].key).toBe("domestic");
    await db().flightOrder.update({ where: { id: a.id }, data: { isInternal: true } });
    expect((await loadAngles(lastDays(7))).issue.orders).toBe(0);
    expect((await loadAngles(lastDays(7), true)).issue.orders).toBe(1);
  });
});
