import { db } from "@/lib/db";
import { flagOn } from "@/lib/flag-store";
import { FLAGS } from "@/lib/flags";
import { getNumberSetting, startOfTodayVN } from "@/lib/settings";
import { issueOrder, ORDER_STATUS, type IssueGate } from "./orders";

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
