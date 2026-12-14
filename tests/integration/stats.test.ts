import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createPayment, markPaid } from "@/lib/booking/orders";
import { loadDashboard, recordSearch } from "@/lib/ops/stats";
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

    const s = await loadDashboard(7);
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

    const all = await loadDashboard(7, true);
    expect(all.orders).toBe(2);
    expect(all.statuses.reduce((n, r) => n + r.count, 0)).toBe(2);
  });
});
