import { db } from "@/lib/db";
import { ORDER_STATUS } from "@/lib/booking/orders";

/** Ngày dạng YYYY-MM-DD theo giờ Việt Nam → khoảng [from, to) theo UTC. */
export function dayRangeVN(day: string): { from: Date; to: Date } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Ngày không hợp lệ");
  const from = new Date(`${day}T00:00:00+07:00`);
  if (Number.isNaN(from.getTime())) throw new Error("Ngày không hợp lệ");
  return { from, to: new Date(from.getTime() + 86_400_000) };
}

export function todayVN(now = new Date()): string {
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

export type AnomalyType =
  | "REFUND_NEEDED"
  | "ISSUE_UNKNOWN"
  | "ISSUE_FAILED"
  | "ISSUING_STUCK"
  | "HOLD_PENDING_STUCK"
  | "PAID_NOT_ISSUED"
  | "AMOUNT_MISMATCH"
  | "DOUBLE_PAYMENT";

export const ANOMALY_LABEL: Record<AnomalyType, string> = {
  REFUND_NEEDED: "Cần hoàn tiền",
  ISSUE_UNKNOWN: "Xuất vé chưa rõ kết quả",
  ISSUE_FAILED: "Xuất vé thất bại (khách đã trả tiền)",
  ISSUING_STUCK: "Đang xuất vé quá 10 phút",
  HOLD_PENDING_STUCK: "Giữ chỗ không rõ kết quả quá 5 phút (có thể còn chỗ giữ trên hãng)",
  PAID_NOT_ISSUED: "Đã trả tiền quá 30 phút chưa xuất vé",
  AMOUNT_MISMATCH: "Số tiền nhận khác tổng đơn",
  DOUBLE_PAYMENT: "Khách trả tiền nhiều lần",
};

export type OrderForCheck = {
  id: string;
  code: string;
  status: string;
  totalAmount: number;
  paidAmount: number | null;
  paidAt: Date | null;
  issuedAt: Date | null;
  /** Lúc tạo đơn; cần cho đơn kẹt ở bước giữ chỗ. */
  createdAt?: Date;
  lastError: string | null;
  paidPayments: number;
};

export type Anomaly = { type: AnomalyType; orderId: string; code: string; detail: string };

/** Tìm đơn bất thường liên quan đến tiền. Hàm thuần, để test. */
export function findAnomalies(orders: OrderForCheck[], now = new Date()): Anomaly[] {
  const out: Anomaly[] = [];
  const add = (o: OrderForCheck, type: AnomalyType, detail = o.lastError ?? "") =>
    out.push({ type, orderId: o.id, code: o.code, detail });
  for (const o of orders) {
    if (o.status === ORDER_STATUS.refundNeeded) add(o, "REFUND_NEEDED");
    if (o.status === ORDER_STATUS.issueUnknown) add(o, "ISSUE_UNKNOWN");
    if (o.status === ORDER_STATUS.issueFailed) add(o, "ISSUE_FAILED");
    if (o.status === ORDER_STATUS.issuing && o.issuedAt && now.getTime() - o.issuedAt.getTime() > 10 * 60_000) {
      add(o, "ISSUING_STUCK");
    }
    if (o.status === ORDER_STATUS.holdPending && o.createdAt && now.getTime() - o.createdAt.getTime() > 5 * 60_000) {
      add(o, "HOLD_PENDING_STUCK", "App dừng giữa lúc gọi giữ chỗ. Kiểm tra trên Tripota theo tên khách, hủy chỗ nếu có.");
    }
    if (o.status === ORDER_STATUS.paid && o.paidAt && now.getTime() - o.paidAt.getTime() > 30 * 60_000) {
      add(o, "PAID_NOT_ISSUED");
    }
    if (o.paidAmount != null && o.paidAmount !== o.totalAmount) {
      add(o, "AMOUNT_MISMATCH", `Nhận ${o.paidAmount}, tổng đơn ${o.totalAmount}`);
    }
    if (o.paidPayments > 1) add(o, "DOUBLE_PAYMENT", `${o.paidPayments} giao dịch đã thanh toán`);
  }
  return out;
}

// Chuỗi trạng thái viết trực tiếp (không dùng ORDER_STATUS) để tránh vòng import với booking/orders ở cấp module.
const WATCH = ["HOLD_PENDING", "REFUND_NEEDED", "ISSUE_UNKNOWN", "ISSUE_FAILED", "ISSUING", "PAID", "ISSUED"];

const STUCK = ["HOLD_PENDING", "REFUND_NEEDED", "ISSUE_UNKNOWN", "ISSUE_FAILED", "ISSUING", "PAID"];

/** Nạp các đơn cần soát (đơn có tiền trong 30 ngày gần đây) rồi tìm bất thường. */
export async function loadAnomalies(now = new Date()): Promise<Anomaly[]> {
  const since = new Date(now.getTime() - 30 * 86_400_000);
  const orders = await db().flightOrder.findMany({
    // Đơn đang có vấn đề luôn được soát; đơn đã trả/đã xuất chỉ soát trong 30 ngày.
    where: { status: { in: WATCH }, OR: [{ paidAt: { gte: since } }, { status: { in: STUCK } }] },
    select: {
      id: true,
      code: true,
      status: true,
      totalAmount: true,
      paidAmount: true,
      paidAt: true,
      issuedAt: true,
      createdAt: true,
      lastError: true,
      _count: { select: { payments: { where: { status: "PAID" } } } },
    },
    take: 500,
  });
  return findAnomalies(
    orders.map((o) => ({ ...o, paidPayments: o._count.payments })),
    now,
  );
}

export type PaymentRow = {
  paidAt: Date;
  provider: string;
  seq: number;
  providerTxnId: string | null;
  amount: number;
  orderCode: string;
  bookingCode: string | null;
  orderStatus: string;
  isInternal: boolean;
};

/** Các khoản đã thanh toán trong một ngày (giờ VN). */
export async function paymentsOfDay(day: string): Promise<PaymentRow[]> {
  const { from, to } = dayRangeVN(day);
  const rows = await db().payment.findMany({
    where: { status: "PAID", paidAt: { gte: from, lt: to } },
    orderBy: { paidAt: "asc" },
    include: { order: { select: { code: true, bookingCode: true, status: true, isInternal: true } } },
  });
  return rows.map((p) => ({
    paidAt: p.paidAt!,
    provider: p.provider,
    seq: p.seq,
    providerTxnId: p.providerTxnId,
    amount: p.amount,
    orderCode: p.order.code,
    bookingCode: p.order.bookingCode,
    orderStatus: p.order.status,
    isInternal: p.order.isInternal,
  }));
}

export function summarize(rows: PaymentRow[]): { provider: string; count: number; total: number }[] {
  const m = new Map<string, { provider: string; count: number; total: number }>();
  for (const r of rows) {
    const s = m.get(r.provider) ?? { provider: r.provider, count: 0, total: 0 };
    s.count++;
    s.total += r.amount;
    m.set(r.provider, s);
  }
  return [...m.values()].sort((a, b) => a.provider.localeCompare(b.provider));
}

function csvCell(v: string | number | null): string {
  let s = v == null ? "" : String(v);
  // Chặn công thức khi mở bằng Excel.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const timeVN = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** CSV đối soát, có BOM để Excel đọc đúng tiếng Việt. */
export function toCsv(rows: PaymentRow[]): string {
  const head = ["Thời điểm (giờ VN)", "Cổng", "Mã GD nội bộ", "Mã GD cổng", "Số tiền", "Đơn", "Mã đặt chỗ", "Trạng thái đơn", "Nội bộ"];
  const lines = rows.map((r) =>
    [timeVN.format(r.paidAt), r.provider, r.seq, r.providerTxnId, r.amount, r.orderCode, r.bookingCode, r.orderStatus, r.isInternal ? "có" : ""]
      .map(csvCell)
      .join(","),
  );
  return `﻿${[head.map(csvCell).join(","), ...lines].join("\r\n")}\r\n`;
}
