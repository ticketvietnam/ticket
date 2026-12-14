import { db } from "@/lib/db";
import { flagOn } from "@/lib/flag-store";
import { FLAGS } from "@/lib/flags";
import { getNumberSetting, startOfTodayVN } from "@/lib/settings";
import { issueOrder, ORDER_STATUS, refreshHold, type IssueGate } from "./orders";

export async function currentIssueGate(): Promise<IssueGate> {
  const [on, dailyLimit, maxAmount, issuedToday] = await Promise.all([
    flagOn(FLAGS.tripotaIssue),
    getNumberSetting("issueDailyLimit"),
    getNumberSetting("issueMaxOrderAmount"),
    db().flightOrder.count({
      where: {
        status: { in: [ORDER_STATUS.issued, ORDER_STATUS.issuing, ORDER_STATUS.issueUnknown] },
        issuedAt: { gte: startOfTodayVN() },
        issueApprovedBy: null,
        mode: { not: "mock" },
      },
    }),
  ]);
  return { flagOn: on, dailyLimit, maxAmount, issuedToday };
}

/** Worker: xuất vé các đơn đã thanh toán, lần lượt từng đơn. */
export async function issuePaidOrders(): Promise<number> {
  const paid = await db().flightOrder.findMany({
    where: { status: ORDER_STATUS.paid },
    orderBy: { paidAt: "asc" },
    select: { id: true },
    take: 20,
  });
  let issued = 0;
  for (const o of paid) {
    // Tính lại hạn mức sau mỗi đơn.
    const r = await issueOrder(o.id, await currentIssueGate());
    if (r === "issued") issued++;
  }
  return issued;
}

/**
 * Worker: soát lại đơn xuất vé chưa rõ kết quả (ISSUE_UNKNOWN quá 5 phút, ISSUING kẹt quá 10 phút)
 * bằng cách đọc trạng thái booking trên hãng. Chỉ đọc: hãng báo đã xuất thì ghi nhận vé và gửi email;
 * hãng báo chưa xuất thì giữ nguyên để nhân viên quyết định xuất lại (tránh trừ tiền hai lần).
 */
export async function recheckUncertainIssues(now = new Date()): Promise<number> {
  const orders = await db().flightOrder.findMany({
    where: {
      OR: [
        { status: ORDER_STATUS.issueUnknown, updatedAt: { lte: new Date(now.getTime() - 5 * 60_000) } },
        { status: ORDER_STATUS.issuing, issuedAt: { lte: new Date(now.getTime() - 10 * 60_000) } },
      ],
    },
    orderBy: { updatedAt: "asc" },
    select: { id: true, code: true },
    take: 20,
  });
  let resolved = 0;
  for (const o of orders) {
    try {
      if ((await refreshHold(o.id, { allowRetry: false })) === "issued") resolved++;
    } catch (err) {
      console.error(`[recheck-issues] ${o.code}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return resolved;
}
