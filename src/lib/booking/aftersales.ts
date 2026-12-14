import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { enqueueNoticeEmail } from "@/lib/email/outbox";
import { raiseAlert } from "@/lib/ops/alerts";
import { hashAccess } from "./orders";

/**
 * Sau bán: khách gửi yêu cầu hoàn/đổi/sửa vé, nhân viên báo phí, khách đồng ý, chủ doanh nghiệp
 * thực hiện với hãng rồi ghi nhận hoàn tiền. Tripota chưa có lệnh hoàn/đổi vé tự động trong tích hợp,
 * nên bước làm với hãng là thủ công; hệ thống giữ trạng thái, tiền và email cho khách.
 */

export const REQUEST_KIND = { refund: "REFUND", change: "CHANGE", correction: "CORRECTION", other: "OTHER" } as const;
export type RequestKind = (typeof REQUEST_KIND)[keyof typeof REQUEST_KIND];

export const KIND_LABEL: Record<string, string> = {
  REFUND: "Hoàn vé",
  CHANGE: "Đổi chuyến/ngày bay",
  CORRECTION: "Sửa thông tin hành khách",
  OTHER: "Yêu cầu khác",
};

export const REQUEST_STATUS = {
  open: "OPEN",
  quoted: "QUOTED",
  accepted: "ACCEPTED",
  done: "DONE",
  rejected: "REJECTED",
  cancelled: "CANCELLED",
} as const;

export const REQUEST_STATUS_LABEL: Record<string, string> = {
  OPEN: "Đã nhận, chờ báo phí",
  QUOTED: "Đã báo phí, chờ bạn xác nhận",
  ACCEPTED: "Bạn đã đồng ý, đang xử lý với hãng",
  DONE: "Hoàn tất",
  REJECTED: "Không thực hiện được",
  CANCELLED: "Đã hủy yêu cầu",
};

const ACTIVE = [REQUEST_STATUS.open, REQUEST_STATUS.quoted, REQUEST_STATUS.accepted] as string[];

/** Báo phí có hiệu lực 24 giờ (giá hãng thay đổi). */
export const QUOTE_TTL_MS = 24 * 3_600_000;

export const REFUND_METHOD_LABEL: Record<string, string> = {
  bank: "Chuyển khoản ngân hàng",
  vnpay: "Hoàn qua VNPay",
  payos: "Hoàn qua payOS",
  other: "Khác",
};

export class AfterSalesError extends Error {
  name = "AfterSalesError";
}

const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 });

/** Loại yêu cầu khách được gửi theo trạng thái đơn. */
export function allowedKinds(orderStatus: string): RequestKind[] {
  if (orderStatus === "ISSUED") return ["REFUND", "CHANGE", "CORRECTION", "OTHER"];
  if (["PAID", "ISSUING", "ISSUE_FAILED", "ISSUE_UNKNOWN", "REFUND_NEEDED", "REFUNDED"].includes(orderStatus)) return ["OTHER"];
  return [];
}

export type QuoteInput = { airlineAmount: number; airlineFee: number; serviceFee: number };

/**
 * Số tiền của báo phí.
 * - Hoàn: khách nhận = tiền hãng hoàn − phí hãng − phí dịch vụ (không âm).
 * - Đổi/sửa/khác: khách trả thêm = chênh lệch giá + phí hãng + phí dịch vụ.
 */
export function quoteAmountFor(kind: string, q: QuoteInput): number {
  for (const v of [q.airlineAmount, q.airlineFee, q.serviceFee]) {
    if (!Number.isInteger(v) || v < 0) throw new AfterSalesError("Số tiền phải là số nguyên không âm.");
  }
  if (kind === REQUEST_KIND.refund) return Math.max(0, q.airlineAmount - q.airlineFee - q.serviceFee);
  return q.airlineAmount + q.airlineFee + q.serviceFee;
}

/** Tìm đơn theo mã + mã truy cập trong link (dùng cho thao tác của khách). */
export async function orderByAccess(code: string, token: string) {
  if (!code || !token) return null;
  const order = await db().flightOrder.findUnique({ where: { code } });
  if (!order || hashAccess(token) !== order.accessHash) return null;
  return order;
}

function alertSoft(key: string, msg: string) {
  return raiseAlert(key, msg).catch((err) => console.error(`[alert] ${err instanceof Error ? err.message : err}`));
}

// ---- Khách ----

export async function createRequest(orderId: string, kind: string, note: string) {
  const text = note.trim().slice(0, 1000);
  if (text.length < 5) throw new AfterSalesError("Vui lòng mô tả yêu cầu (ít nhất 5 ký tự).");
  const req = await db().$transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (!(allowedKinds(order.status) as string[]).includes(kind)) {
      throw new AfterSalesError("Đơn ở trạng thái hiện tại không nhận loại yêu cầu này.");
    }
    const open = await tx.serviceRequest.count({ where: { orderId, status: { in: ACTIVE } } });
    if (open > 0) throw new AfterSalesError("Đơn đang có một yêu cầu chưa xử lý xong.");
    const r = await tx.serviceRequest.create({ data: { orderId, kind, customerNote: text } });
    await enqueueNoticeEmail(tx, orderId, `req:${r.id}:open`, {
      subject: `Đã nhận yêu cầu ${KIND_LABEL[kind].toLowerCase()} đơn ${order.code}`,
      intro: `Chúng tôi đã nhận yêu cầu "${KIND_LABEL[kind]}" của đơn ${order.code}. Nhân viên sẽ kiểm tra điều kiện vé với hãng và báo phí cho bạn trong giờ hỗ trợ.`,
      lines: [{ title: "Nội dung", items: [text] }],
    });
    return { ...r, code: order.code };
  });
  await alertSoft(`req:${req.id}:open`, `📝 Yêu cầu ${KIND_LABEL[kind]} đơn ${req.code}: ${text.slice(0, 200)}`);
  return req;
}

/** Khách hủy yêu cầu chưa được thực hiện. */
export async function cancelRequestByCustomer(orderId: string, requestId: string): Promise<void> {
  const r = await db().serviceRequest.updateMany({
    where: { id: requestId, orderId, status: { in: [REQUEST_STATUS.open, REQUEST_STATUS.quoted] } },
    data: { status: REQUEST_STATUS.cancelled, closedAt: new Date() },
  });
  if (r.count === 0) throw new AfterSalesError("Yêu cầu không còn hủy được.");
}

/** Khách đồng ý hoặc từ chối báo phí. */
export async function respondQuote(orderId: string, requestId: string, accept: boolean, now = new Date()): Promise<void> {
  const req = await db().serviceRequest.findFirst({ where: { id: requestId, orderId }, include: { order: true } });
  if (!req || req.status !== REQUEST_STATUS.quoted) throw new AfterSalesError("Báo phí không còn hiệu lực.");
  if (accept && req.quoteExpiresAt && req.quoteExpiresAt < now) {
    throw new AfterSalesError("Báo phí đã quá 24 giờ, vui lòng gửi lại yêu cầu để được báo phí mới.");
  }
  const r = await db().serviceRequest.updateMany({
    where: { id: requestId, status: REQUEST_STATUS.quoted },
    data: accept
      ? { status: REQUEST_STATUS.accepted, acceptedAt: now }
      : { status: REQUEST_STATUS.cancelled, closedAt: now },
  });
  if (r.count === 0) throw new AfterSalesError("Báo phí không còn hiệu lực.");
  if (accept) {
    await alertSoft(
      `req:${requestId}:accepted`,
      `✅ Khách đồng ý ${KIND_LABEL[req.kind]} đơn ${req.order.code} (${vnd.format(req.quoteAmount ?? 0)}). Cần thực hiện với hãng.`,
    );
  }
}

// ---- Nhân viên ----

export async function quoteRequest(requestId: string, q: QuoteInput, note: string, by: string, now = new Date()) {
  const req = await db().serviceRequest.findUniqueOrThrow({ where: { id: requestId }, include: { order: true } });
  if (req.status !== REQUEST_STATUS.open && req.status !== REQUEST_STATUS.quoted) {
    throw new AfterSalesError("Chỉ báo phí cho yêu cầu đang mở hoặc đã báo phí.");
  }
  const amount = quoteAmountFor(req.kind, q);
  if (req.kind === REQUEST_KIND.refund && amount > req.order.totalAmount) {
    throw new AfterSalesError("Tiền hoàn lớn hơn tổng tiền đơn.");
  }
  const expires = new Date(now.getTime() + QUOTE_TTL_MS);
  await db().$transaction(async (tx) => {
    await tx.serviceRequest.update({
      where: { id: requestId },
      data: {
        status: REQUEST_STATUS.quoted,
        ...q,
        quoteAmount: amount,
        quoteNote: note.trim().slice(0, 1000) || null,
        quoteExpiresAt: expires,
        quotedAt: now,
        handledBy: by,
      },
    });
    const refund = req.kind === REQUEST_KIND.refund;
    await enqueueNoticeEmail(tx, req.orderId, `req:${requestId}:quoted:${now.getTime()}`, {
      subject: `Báo phí ${KIND_LABEL[req.kind].toLowerCase()} đơn ${req.order.code}`,
      intro: refund
        ? `Vé của bạn được hoàn ${vnd.format(amount)}. Vui lòng mở đơn để đồng ý trong 24 giờ; sau khi bạn đồng ý chúng tôi mới thực hiện hoàn vé với hãng.`
        : `Phí thực hiện yêu cầu là ${vnd.format(amount)}. Vui lòng mở đơn để đồng ý trong 24 giờ.`,
      lines: [
        {
          title: "Chi tiết",
          items: refund
            ? [
                `Hãng hoàn: ${vnd.format(q.airlineAmount)}`,
                `Phí hoàn của hãng: ${vnd.format(q.airlineFee)}`,
                `Phí dịch vụ: ${vnd.format(q.serviceFee)}`,
                `Bạn nhận: ${vnd.format(amount)}`,
              ]
            : [
                `Chênh lệch giá vé: ${vnd.format(q.airlineAmount)}`,
                `Phí của hãng: ${vnd.format(q.airlineFee)}`,
                `Phí dịch vụ: ${vnd.format(q.serviceFee)}`,
                `Tổng phải trả: ${vnd.format(amount)}`,
              ],
        },
        ...(note.trim() ? [{ title: "Ghi chú", items: [note.trim()] }] : []),
      ],
      cta: "Xem và xác nhận",
    });
  });
  return amount;
}

export async function rejectRequest(requestId: string, note: string, by: string): Promise<void> {
  const text = note.trim().slice(0, 1000);
  if (!text) throw new AfterSalesError("Cần ghi lý do để gửi khách.");
  await db().$transaction(async (tx) => {
    const req = await tx.serviceRequest.findUniqueOrThrow({ where: { id: requestId }, include: { order: true } });
    const r = await tx.serviceRequest.updateMany({
      where: { id: requestId, status: { in: ACTIVE } },
      data: { status: REQUEST_STATUS.rejected, resultNote: text, handledBy: by, closedAt: new Date() },
    });
    if (r.count === 0) throw new AfterSalesError("Yêu cầu đã đóng.");
    await enqueueNoticeEmail(tx, req.orderId, `req:${requestId}:rejected`, {
      subject: `Yêu cầu ${KIND_LABEL[req.kind].toLowerCase()} đơn ${req.order.code} không thực hiện được`,
      intro: `Rất tiếc, yêu cầu "${KIND_LABEL[req.kind]}" của đơn ${req.order.code} không thực hiện được.`,
      lines: [{ title: "Lý do", items: [text] }],
    });
  });
}

/**
 * Hoàn tất yêu cầu không phải hoàn tiền (đổi, sửa, khác) sau khi đã làm với hãng.
 * Đổi/sửa cần khách đã đồng ý báo phí; yêu cầu khác có thể đóng ngay.
 */
export async function completeRequest(requestId: string, note: string, by: string): Promise<void> {
  const text = note.trim().slice(0, 1000);
  if (!text) throw new AfterSalesError("Cần ghi kết quả để gửi khách.");
  await db().$transaction(async (tx) => {
    const req = await tx.serviceRequest.findUniqueOrThrow({ where: { id: requestId }, include: { order: true } });
    if (req.kind === REQUEST_KIND.refund) throw new AfterSalesError("Yêu cầu hoàn vé được hoàn tất bằng bước ghi nhận hoàn tiền.");
    const from = req.kind === REQUEST_KIND.other ? ACTIVE : [REQUEST_STATUS.accepted];
    const r = await tx.serviceRequest.updateMany({
      where: { id: requestId, status: { in: from } },
      data: { status: REQUEST_STATUS.done, resultNote: text, handledBy: by, closedAt: new Date() },
    });
    if (r.count === 0) throw new AfterSalesError("Yêu cầu chưa được khách đồng ý hoặc đã đóng.");
    await enqueueNoticeEmail(tx, req.orderId, `req:${requestId}:done`, {
      subject: `Đã xử lý yêu cầu ${KIND_LABEL[req.kind].toLowerCase()} đơn ${req.order.code}`,
      intro: `Yêu cầu "${KIND_LABEL[req.kind]}" của đơn ${req.order.code} đã được xử lý.`,
      lines: [{ title: "Kết quả", items: [text] }],
    });
  });
}

export type RefundInput = {
  orderId: string;
  requestId?: string | null;
  amount: number;
  method: string;
  reference: string;
  note?: string;
  by: string;
};

/** Khóa dòng đơn trong giao dịch để hai thao tác tiền không chạy chồng nhau. */
async function lockOrder(tx: Prisma.TransactionClient, orderId: string) {
  await tx.$queryRaw`SELECT id FROM "FlightOrder" WHERE id = ${orderId} FOR UPDATE`;
  return tx.flightOrder.findUniqueOrThrow({ where: { id: orderId } });
}

/**
 * Ghi nhận đã hoàn tiền cho khách. Tổng hoàn không vượt tổng tiền đã thu qua các giao dịch PAID.
 * - Có yêu cầu hoàn vé đã được khách đồng ý: đóng yêu cầu, đơn → REFUNDED.
 * - Đơn REFUND_NEEDED / ISSUE_FAILED (chưa có vé): đơn → REFUNDED.
 * - Đơn còn vé (trả thừa, trả hai lần): giữ trạng thái, chỉ ghi khoản hoàn.
 */
export async function recordRefund(input: RefundInput) {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new AfterSalesError("Số tiền hoàn phải lớn hơn 0.");
  if (!REFUND_METHOD_LABEL[input.method]) throw new AfterSalesError("Phương thức hoàn không hợp lệ.");
  const reference = input.reference.trim().slice(0, 100);
  if (!reference) throw new AfterSalesError("Cần mã giao dịch hoàn tiền.");

  return db().$transaction(async (tx) => {
    const order = await lockOrder(tx, input.orderId);
    const paid = await tx.payment.aggregate({ where: { orderId: order.id, status: "PAID" }, _sum: { amount: true } });
    const paidTotal = paid._sum.amount ?? 0;
    if (order.refundedAmount + input.amount > paidTotal) {
      throw new AfterSalesError(`Vượt số tiền đã thu: đã thu ${paidTotal}, đã hoàn ${order.refundedAmount}.`);
    }

    let closeOrder = ["REFUND_NEEDED", "ISSUE_FAILED"].includes(order.status);
    if (input.requestId) {
      const req = await tx.serviceRequest.findFirst({ where: { id: input.requestId, orderId: order.id } });
      if (!req || req.kind !== REQUEST_KIND.refund || req.status !== REQUEST_STATUS.accepted) {
        throw new AfterSalesError("Yêu cầu hoàn vé chưa được khách đồng ý hoặc đã đóng.");
      }
      await tx.serviceRequest.update({
        where: { id: req.id },
        data: { status: REQUEST_STATUS.done, handledBy: input.by, closedAt: new Date(), resultNote: input.note || null },
      });
      closeOrder = true;
    }

    const refund = await tx.refund.create({
      data: {
        orderId: order.id,
        requestId: input.requestId || null,
        amount: input.amount,
        method: input.method,
        reference,
        note: input.note?.trim().slice(0, 500) || null,
        createdBy: input.by,
      },
    });
    await tx.flightOrder.update({
      where: { id: order.id },
      data: {
        refundedAmount: { increment: input.amount },
        ...(closeOrder ? { status: "REFUNDED", lastError: null } : {}),
      },
    });
    await enqueueNoticeEmail(tx, order.id, `refund:${refund.id}`, {
      subject: `Đã hoàn ${vnd.format(input.amount)} cho đơn ${order.code}`,
      intro: `Chúng tôi đã hoàn ${vnd.format(input.amount)} cho đơn ${order.code}. Thời gian tiền về tài khoản tùy ngân hàng, thường 1–3 ngày làm việc.`,
      lines: [{ title: "Thông tin hoàn tiền", items: [REFUND_METHOD_LABEL[input.method], `Mã giao dịch: ${reference}`] }],
    });
    return refund;
  });
}

/** Xuất vé thất bại chắc chắn: thử xuất lại (đưa về PAID để worker xuất). */
export async function retryIssue(orderId: string): Promise<void> {
  const r = await db().flightOrder.updateMany({ where: { id: orderId, status: "ISSUE_FAILED" }, data: { status: "PAID", lastError: null } });
  if (r.count === 0) throw new AfterSalesError("Chỉ thử lại được đơn xuất vé lỗi.");
}

/** Xuất vé thất bại chắc chắn và không xuất lại: chuyển sang chờ hoàn tiền. */
export async function giveUpIssue(orderId: string, by: string): Promise<void> {
  const r = await db().flightOrder.updateMany({
    where: { id: orderId, status: "ISSUE_FAILED" },
    data: { status: "REFUND_NEEDED", lastError: `Không xuất được vé, ${by} chuyển sang hoàn tiền` },
  });
  if (r.count === 0) throw new AfterSalesError("Chỉ áp dụng cho đơn xuất vé lỗi.");
}
