import { db } from "@/lib/db";
import { currentIssueGate } from "@/lib/booking/issue";
import { loadAnomalies, type Anomaly } from "./reconcile";

/**
 * Khối "việc cần xử lý hôm nay" ở đầu trang quản trị: những gì nhân viên phải làm ngay,
 * mỗi mục có số lượng và vài đơn đầu để bấm vào.
 */

export type TodayOrder = { code: string; contactName: string; status: string; at: Date | string | null; route: string };
export type TodayRequest = { id: string; kind: string; status: string; orderCode: string; createdAt: Date };

export type Today = {
  /** Giữ chỗ hết hạn trong HOLD_SOON_HOURS giờ tới, chưa thanh toán: nên nhắc khách. */
  holdsExpiring: TodayOrder[];
  /** Đã nhận tiền mà chưa có vé (đang chờ xuất, lỗi, chưa rõ, chờ hoàn). */
  paidNotIssued: TodayOrder[];
  /** Yêu cầu đổi/hoàn đang chờ nhân viên (mới gửi, hoặc khách đã đồng ý báo giá). */
  requests: TodayRequest[];
  /** Đơn đã xuất có chặng bay trong 48 giờ tới (theo giờ sân bay đi). */
  departing: TodayOrder[];
  anomalies: Anomaly[];
  issue: { flagOn: boolean; dailyLimit: number; issuedToday: number; remaining: number };
};

export const HOLD_SOON_HOURS = 6;
export const DEPART_HOURS = 48;
const LIST = 5;

const route = (itinerary: unknown) =>
  ((itinerary as { journeys?: { from: string; to: string }[] } | null)?.journeys ?? []).map((j) => `${j.from}-${j.to}`).join(" / ");

/** Giờ địa phương VN dạng 2027-01-05T07:00 để so với departAt (giờ sân bay, không múi giờ). */
function localVN(d: Date): string {
  return new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 16);
}

export async function loadToday(now = new Date()): Promise<Today> {
  const soon = new Date(now.getTime() + HOLD_SOON_HOURS * 3_600_000);
  const departFrom = localVN(now);
  const departTo = localVN(new Date(now.getTime() + DEPART_HOURS * 3_600_000));
  const [holds, paid, requests, departing, anomalies, gate] = await Promise.all([
    db().flightOrder.findMany({
      where: { status: "HELD", holdExpiresAt: { gt: now, lte: soon } },
      orderBy: { holdExpiresAt: "asc" },
      select: { code: true, contactName: true, status: true, holdExpiresAt: true, itinerary: true },
    }),
    db().flightOrder.findMany({
      where: { status: { in: ["PAID", "ISSUING", "ISSUE_FAILED", "ISSUE_UNKNOWN", "REFUND_NEEDED"] } },
      orderBy: { paidAt: "asc" },
      select: { code: true, contactName: true, status: true, paidAt: true, itinerary: true },
    }),
    db().serviceRequest.findMany({
      where: { status: { in: ["OPEN", "ACCEPTED"] } },
      orderBy: { createdAt: "asc" },
      select: { id: true, kind: true, status: true, createdAt: true, order: { select: { code: true } } },
    }),
    db().$queryRaw<{ code: string; contactName: string; status: string; itinerary: unknown; departAt: string }[]>`
      SELECT o.code, o."contactName", o.status, o.itinerary, min(j->>'departAt') AS "departAt"
      FROM "FlightOrder" o, jsonb_array_elements(o.itinerary->'journeys') j
      WHERE o.status = 'ISSUED' AND j->>'departAt' >= ${departFrom} AND j->>'departAt' < ${departTo}
      GROUP BY o.id ORDER BY 5`,
    loadAnomalies(now),
    currentIssueGate(),
  ]);
  return {
    holdsExpiring: holds.map((o) => ({ code: o.code, contactName: o.contactName, status: o.status, at: o.holdExpiresAt, route: route(o.itinerary) })),
    paidNotIssued: paid.map((o) => ({ code: o.code, contactName: o.contactName, status: o.status, at: o.paidAt, route: route(o.itinerary) })),
    requests: requests.map((r) => ({ id: r.id, kind: r.kind, status: r.status, orderCode: r.order.code, createdAt: r.createdAt })),
    departing: departing.map((o) => ({ code: o.code, contactName: o.contactName, status: o.status, at: o.departAt, route: route(o.itinerary) })),
    anomalies,
    issue: {
      flagOn: gate.flagOn,
      dailyLimit: gate.dailyLimit,
      issuedToday: gate.issuedToday,
      remaining: Math.max(0, gate.dailyLimit - gate.issuedToday),
    },
  };
}

export const TODAY_LIST = LIST;
