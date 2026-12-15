import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { loadToday } from "@/lib/ops/today";
import { heldOrder } from "./helpers";

const localVN = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 19);

describe("việc cần xử lý hôm nay", () => {
  it("giữ chỗ sắp hết hạn, đã trả chưa có vé, yêu cầu chờ, chuyến 48 giờ tới", async () => {
    const now = new Date();
    const a = await heldOrder("a@vidu.vn");
    const b = await heldOrder("b@vidu.vn");
    const c = await heldOrder("c@vidu.vn");
    await db().flightOrder.update({ where: { id: a.id }, data: { holdExpiresAt: new Date(now.getTime() + 2 * 3_600_000) } });
    await db().flightOrder.update({ where: { id: b.id }, data: { status: "ISSUE_FAILED", paidAt: now, paidAmount: b.totalAmount } });
    const itin = c.itinerary as { journeys: { departAt: string }[] };
    itin.journeys[0].departAt = localVN(new Date(now.getTime() + 20 * 3_600_000));
    await db().flightOrder.update({ where: { id: c.id }, data: { status: "ISSUED", issuedAt: now, itinerary: itin } });
    await db().serviceRequest.create({ data: { orderId: c.id, kind: "REFUND", customerNote: "Hoàn giúp" } });

    const t = await loadToday(now);
    expect(t.holdsExpiring.map((o) => o.code)).toEqual([a.code]);
    expect(t.paidNotIssued.map((o) => o.code)).toEqual([b.code]);
    expect(t.departing.map((o) => o.code)).toEqual([c.code]);
    expect(t.requests.map((r) => r.orderCode)).toEqual([c.code]);
    expect(t.anomalies.some((x) => x.code === b.code && x.type === "ISSUE_FAILED")).toBe(true);
    expect(t.issue.dailyLimit).toBeGreaterThan(0);
  });
});
