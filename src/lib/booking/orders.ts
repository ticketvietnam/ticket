import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import {
  cancelBooking,
  issueBooking,
  holdOffer,
  netTotal,
  offerFee,
  saleOffer,
  publicMessage,
  retrieveBooking,
  type StoredOffer,
} from "@/lib/tripota";
import { describeError } from "@/lib/tripota/client";
import { mockScenario } from "@/lib/tripota/mock";
import { enqueueNoticeEmail, enqueueOrderEmail } from "@/lib/email/outbox";
import { raiseAlert } from "@/lib/ops/alerts";
import type { EmailKind, Notice } from "@/lib/email/templates";
import { toTripotaContacts, toTripotaPassengers, type ContactInput, type PassengerInput } from "./passengers";

export const ORDER_STATUS = {
  holdPending: "HOLD_PENDING",
  held: "HELD",
  holdFailed: "HOLD_FAILED",
  cancelled: "CANCELLED",
  expired: "EXPIRED",
  paid: "PAID",
  issuing: "ISSUING",
  issued: "ISSUED",
  issueFailed: "ISSUE_FAILED",
  issueUnknown: "ISSUE_UNKNOWN",
  refundNeeded: "REFUND_NEEDED",
  refunded: "REFUNDED",
} as const;

export const STATUS_LABEL: Record<string, string> = {
  HOLD_PENDING: "Đang giữ chỗ",
  HELD: "Đã giữ chỗ, chờ thanh toán",
  HOLD_FAILED: "Giữ chỗ không thành công",
  CANCELLED: "Đã hủy",
  EXPIRED: "Hết hạn giữ chỗ",
  PAID: "Đã thanh toán, đang xuất vé",
  ISSUING: "Đang xuất vé",
  ISSUED: "Đã xuất vé",
  ISSUE_FAILED: "Xuất vé lỗi, nhân viên đang xử lý",
  ISSUE_UNKNOWN: "Đang xác minh xuất vé",
  REFUND_NEEDED: "Đã nhận tiền nhưng chỗ đã hủy, chờ hoàn tiền",
  REFUNDED: "Đã hoàn tiền",
};

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newOrderCode(): string {
  const bytes = randomBytes(6);
  return "TVN" + Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
}

export function hashAccess(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type CreateHoldResult =
  | { ok: true; code: string; token: string }
  | { ok: false; code?: string; token?: string; error: string };

/**
 * Tạo đơn rồi giữ chỗ trên Tripota (autoIssue=false).
 * Đơn được ghi trước khi gọi Tripota, để nếu app chết giữa chừng vẫn còn dấu vết đối soát.
 */
export async function createHold(
  entry: StoredOffer,
  contact: ContactInput,
  passengers: PassengerInput[],
  isInternal: boolean,
): Promise<CreateHoldResult> {
  const token = randomBytes(18).toString("base64url");
  const fee = offerFee(entry);
  const order = await db().flightOrder.create({
    data: {
      code: newOrderCode(),
      status: ORDER_STATUS.holdPending,
      mode: entry.mode,
      system: entry.system,
      totalAmount: netTotal(entry) + fee.total,
      netAmount: netTotal(entry),
      serviceFee: fee.total,
      feeRule: fee.rule ? ({ ...fee.rule, perPax: fee.perPax } as Prisma.InputJsonValue) : undefined,
      currency: entry.offer.currency,
      // Khách thấy giá bán: hành trình chụp với giá đã gồm phí.
      itinerary: saleOffer(entry) as unknown as Prisma.InputJsonValue,
      contactName: contact.name,
      contactEmail: contact.email,
      contactPhone: contact.phone,
      passengers: passengers as unknown as Prisma.InputJsonValue,
      isInternal,
      accessHash: hashAccess(token),
      accessToken: token,
      termsAcceptedAt: new Date(),
    },
  });

  try {
    const scenario = entry.mode === "mock" ? mockScenario(contact.email) : null;
    const result = await holdOffer(entry, { ...toTripotaContacts(contact), passengers: toTripotaPassengers(passengers) }, scenario);
    await db().flightOrder.update({
      where: { id: order.id },
      data: {
        status: ORDER_STATUS.held,
        bookingCode: result.bookingCode,
        // Giá nhập theo Tripota lúc giữ chỗ; phí dịch vụ giữ nguyên.
        netAmount: result.totalAmount,
        totalAmount: result.totalAmount + fee.total,
        holdExpiresAt: result.expiresAt,
      },
    });
    await queueEmail(order.id, "hold");
    return { ok: true, code: order.code, token };
  } catch (err) {
    console.warn(`[booking] giữ chỗ ${order.code} lỗi: ${describeError(err)}`);
    await db().flightOrder.update({
      where: { id: order.id },
      data: { status: ORDER_STATUS.holdFailed, lastError: describeError(err) },
    });
    return { ok: false, code: order.code, token, error: publicMessage(err) };
  }
}

/** Hủy chỗ đang giữ. Dùng cho quản trị và worker hết hạn. */
export async function cancelHold(orderId: string, finalStatus: "CANCELLED" | "EXPIRED"): Promise<void> {
  const order = await db().flightOrder.findUniqueOrThrow({ where: { id: orderId } });
  if (order.status !== ORDER_STATUS.held || !order.bookingCode) return;
  try {
    await cancelBooking(order.mode, order.system, order.bookingCode);
    await db().flightOrder.update({ where: { id: orderId }, data: { status: finalStatus, lastError: null } });
    if (finalStatus === ORDER_STATUS.expired) await queueNotice(orderId, "expired", expiredNotice(order.code));
  } catch (err) {
    await db().flightOrder.update({ where: { id: orderId }, data: { lastError: `Hủy lỗi: ${describeError(err)}` } });
    throw err;
  }
}

/** Sau bao lâu thì đơn HOLD_PENDING được coi là kẹt (app dừng giữa lúc gọi giữ chỗ). */
export const HOLD_PENDING_STUCK_MS = 5 * 60_000;

/** Nhân viên đóng đơn kẹt ở bước giữ chỗ sau khi đã kiểm tra trên Tripota. */
export async function closeStuckHold(orderId: string, by: string, now = new Date()): Promise<boolean> {
  const r = await db().flightOrder.updateMany({
    where: { id: orderId, status: ORDER_STATUS.holdPending, createdAt: { lte: new Date(now.getTime() - HOLD_PENDING_STUCK_MS) } },
    data: { status: ORDER_STATUS.holdFailed, lastError: `Giữ chỗ không rõ kết quả, ${by} đã kiểm tra và đóng đơn` },
  });
  return r.count > 0;
}

/**
 * Đọc lại trạng thái từ Tripota.
 * - Chỗ đã bị hãng hủy: cập nhật đơn.
 * - Xuất vé không rõ kết quả: TICKETED thì ghi nhận vé; còn OK (chưa xuất) thì trả về PAID để xuất lại.
 */
export async function refreshHold(orderId: string, opts: { allowRetry?: boolean } = {}): Promise<"issued" | "paid" | "unchanged"> {
  const allowRetry = opts.allowRetry ?? true;
  const order = await db().flightOrder.findUniqueOrThrow({ where: { id: orderId } });
  if (!order.bookingCode) return "unchanged";
  const r = await retrieveBooking(order.mode, order.system, order.bookingCode, order.mode === "mock" ? mockScenario(order.contactEmail) : null);
  const data: Prisma.FlightOrderUpdateInput = { lastError: null };
  if (r.expiresAt && order.status === ORDER_STATUS.held) data.holdExpiresAt = r.expiresAt;
  if (r.bookingStatus === "CANCELED" && order.status === ORDER_STATUS.held) data.status = ORDER_STATUS.cancelled;
  const uncertain = [ORDER_STATUS.issueUnknown, ORDER_STATUS.issueFailed, ORDER_STATUS.issuing] as string[];
  if (uncertain.includes(order.status)) {
    if (r.bookingStatus === "TICKETED") {
      data.status = ORDER_STATUS.issued;
      data.issuedAt = order.issuedAt ?? new Date();
      if (r.tickets.length) data.tickets = r.tickets as unknown as Prisma.InputJsonValue;
    } else if (r.bookingStatus === "OK" && allowRetry) {
      data.status = ORDER_STATUS.paid;
    } else if (r.bookingStatus === "OK") {
      // Worker tự soát chỉ ghi nhận; xuất lại (có thể trừ tiền) để nhân viên bấm "Kiểm tra".
      data.lastError = "Hãng báo chưa xuất vé. Nhân viên bấm Kiểm tra ở trang đơn hàng để xuất lại.";
    } else {
      data.lastError = `Trạng thái hãng: ${r.bookingStatus ?? "không rõ"}`;
    }
  }
  // Chỉ ghi khi đơn chưa đổi trạng thái trong lúc hỏi hãng (vd. lượt xuất vé khác vừa xong).
  const saved = await db().flightOrder.updateMany({ where: { id: orderId, status: order.status }, data: data as Prisma.FlightOrderUpdateManyMutationInput });
  if (saved.count === 0) return "unchanged";
  if (data.status === ORDER_STATUS.issued) await queueEmail(orderId, "issued");
  return data.status === ORDER_STATUS.issued ? "issued" : data.status === ORDER_STATUS.paid ? "paid" : "unchanged";
}

async function queueNotice(orderId: string, key: string, notice: Notice): Promise<void> {
  try {
    await enqueueNoticeEmail(db(), orderId, key, notice);
  } catch (err) {
    console.error(`[email] không xếp được email ${key} cho đơn ${orderId}: ${describeError(err)}`);
  }
}

export function expiredNotice(code: string): Notice {
  return {
    subject: `Đơn ${code} đã hết hạn giữ chỗ`,
    intro: `Chỗ giữ của đơn ${code} đã được hủy vì chưa nhận được thanh toán trước hạn. Bạn chưa bị trừ tiền. Nếu vẫn muốn đi, vui lòng tìm và đặt lại chuyến bay.`,
  };
}

export function issueDelayNotice(code: string): Notice {
  return {
    subject: `Đơn ${code}: vé đang được xử lý`,
    intro: `Chúng tôi đã nhận thanh toán đơn ${code} nhưng hãng chưa xác nhận xuất vé. Nhân viên đang xử lý và sẽ gửi vé cho bạn sớm nhất. Nếu không xuất được vé, chúng tôi sẽ liên hệ để hoàn tiền.`,
  };
}

/** Xếp email ngoài giao dịch: lỗi ghi hộp thư đi không được làm hỏng bước đặt vé. */
async function queueEmail(orderId: string, kind: EmailKind): Promise<void> {
  try {
    await enqueueOrderEmail(db(), orderId, kind);
  } catch (err) {
    console.error(`[email] không xếp được email ${kind} cho đơn ${orderId}: ${describeError(err)}`);
  }
}

// ---- Thanh toán ----

export type PaidResult = "paid" | "already" | "not_found" | "amount_mismatch" | "refund_needed";

/**
 * Ghi nhận một khoản thanh toán đã được cổng xác nhận (đã kiểm chữ ký).
 * Chạy được nhiều lần cho cùng giao dịch (IPN gửi lại) mà không ghi trùng.
 */
export async function markPaid(
  paymentSeq: number,
  amount: number,
  providerTxnId: string | null,
  raw: unknown,
): Promise<PaidResult> {
  const result = await markPaidTx(paymentSeq, amount, providerTxnId, raw);
  if (result === "amount_mismatch") {
    await raiseAlert(`payment:${paymentSeq}:amount`, `⚠️ Cổng báo số tiền ${amount} VND khác giao dịch nội bộ #${paymentSeq}; chưa ghi nhận thanh toán.`).catch(
      (err) => console.error(`[alert] ${describeError(err)}`),
    );
  }
  return result;
}

async function markPaidTx(
  paymentSeq: number,
  amount: number,
  providerTxnId: string | null,
  raw: unknown,
): Promise<PaidResult> {
  return db().$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { seq: paymentSeq }, include: { order: true } });
    if (!payment) return "not_found";
    if (payment.status === "PAID") return "already";
    if (Math.round(amount) !== payment.amount) return "amount_mismatch";
    const now = new Date();
    const claimed = await tx.payment.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: { status: "PAID", paidAt: now, providerTxnId, raw: raw as Prisma.InputJsonValue },
    });
    if (claimed.count === 0) return "already";
    const order = payment.order;
    if (order.status === ORDER_STATUS.held) {
      await tx.flightOrder.update({
        where: { id: order.id },
        data: { status: ORDER_STATUS.paid, paidAt: now, paidAmount: amount, lastError: null },
      });
      await enqueueOrderEmail(tx, order.id, "paid");
      return "paid";
    }
    // Tiền về khi chỗ đã hủy/hết hạn, hoặc đơn đã được trả bằng giao dịch khác.
    const keepStatus = order.status === ORDER_STATUS.paid || order.status === ORDER_STATUS.issued;
    await tx.flightOrder.update({
      where: { id: order.id },
      data: {
        status: keepStatus ? order.status : ORDER_STATUS.refundNeeded,
        lastError: `Nhận thêm ${amount} VND qua ${payment.provider} (${providerTxnId ?? "?"}) khi đơn ở trạng thái ${order.status}: cần hoàn tiền`,
      },
    });
    if (!keepStatus) await enqueueOrderEmail(tx, order.id, "refund");
    return "refund_needed";
  });
}

/** Tạo bản ghi thanh toán mới cho đơn đang giữ chỗ. */
export async function createPayment(orderId: string, provider: string, createdBy?: string) {
  const order = await db().flightOrder.findUniqueOrThrow({ where: { id: orderId } });
  if (order.status !== ORDER_STATUS.held) throw new Error("Đơn không ở trạng thái chờ thanh toán.");
  if (order.holdExpiresAt && order.holdExpiresAt.getTime() - Date.now() < 20 * 60_000) {
    throw new Error("Chỗ giữ sắp hết hạn, không thể thanh toán. Vui lòng đặt lại.");
  }
  return db().payment.create({ data: { orderId, provider, amount: order.totalAmount, createdBy } });
}

/** Hạn của link thanh toán: 15 phút, và kết thúc trước hạn giữ chỗ 20 phút. */
export function paymentDeadline(holdExpiresAt: Date | null, now = new Date()): Date {
  const cap = now.getTime() + 15 * 60_000;
  return new Date(holdExpiresAt ? Math.min(cap, holdExpiresAt.getTime() - 20 * 60_000) : cap);
}

// ---- Xuất vé ----

export type IssueGate = { flagOn: boolean; dailyLimit: number; maxAmount: number; issuedToday: number };

/** Lý do chưa được tự xuất vé, hoặc null nếu được xuất. */
export function issueBlocker(
  order: { totalAmount: number; issueApprovedBy: string | null; mode?: string; contactEmail?: string },
  gate: IssueGate,
): string | null {
  // Đơn dữ liệu mẫu không gọi Tripota, không mất tiền: xuất vé mẫu ngay, không cần công tắc hay hạn mức.
  if (order.mode === "mock") {
    return mockScenario(order.contactEmail) === "giu-trangthai" ? "Đơn mẫu giữ nguyên trạng thái" : null;
  }
  if (!gate.flagOn) return "Công tắc xuất vé đang tắt";
  if (order.issueApprovedBy) return null;
  if (gate.issuedToday >= gate.dailyLimit) return `Đã đủ ${gate.dailyLimit} đơn tự xuất hôm nay, chờ duyệt tay`;
  if (order.totalAmount > gate.maxAmount) return `Đơn vượt ${gate.maxAmount} VND, chờ duyệt tay`;
  return null;
}

/**
 * Xuất vé cho một đơn đã thanh toán. Nhận đơn bằng cập nhật có điều kiện PAID → ISSUING
 * để hai tiến trình không cùng xuất một đơn.
 */
export async function issueOrder(orderId: string, gate: IssueGate): Promise<string> {
  const order = await db().flightOrder.findUniqueOrThrow({ where: { id: orderId } });
  if (order.status !== ORDER_STATUS.paid || !order.bookingCode) return "skip";
  const blocker = issueBlocker(order, gate);
  if (blocker) {
    if (order.lastError !== blocker) await db().flightOrder.update({ where: { id: orderId }, data: { lastError: blocker } });
    return "blocked";
  }
  const claimed = await db().flightOrder.updateMany({
    where: { id: orderId, status: ORDER_STATUS.paid },
    // issuedAt ghi từ lúc bắt đầu xuất, để đơn đang xuất cũng được tính vào hạn mức ngày.
    data: { status: ORDER_STATUS.issuing, lastError: null, issuedAt: new Date() },
  });
  if (claimed.count === 0) return "skip";
  try {
    const tickets =
      order.mode === "mock"
        ? await issueBooking(order.mode, order.system, order.bookingCode, mockScenario(order.contactEmail), order.passengers as PassengerInput[])
        : await issueBooking(order.mode, order.system, order.bookingCode);
    await db().flightOrder.update({
      where: { id: orderId },
      data: { status: ORDER_STATUS.issued, tickets: tickets as unknown as Prisma.InputJsonValue },
    });
    await queueEmail(orderId, "issued");
    return "issued";
  } catch (err) {
    // status=false từ Tripota là thất bại chắc chắn; lỗi mạng/hết giờ thì chưa biết vé đã xuất hay chưa.
    // Chỉ HTTP 200 status=false hoặc 4xx mới chắc chắn chưa xuất; 5xx có thể đã xử lý.
    const http = (err as { httpStatus?: number | null }).httpStatus;
    const definite = err instanceof Error && err.name === "TripotaError" && typeof http === "number" && http < 500;
    await db().flightOrder.update({
      where: { id: orderId },
      data: { status: definite ? ORDER_STATUS.issueFailed : ORDER_STATUS.issueUnknown, lastError: describeError(err) },
    });
    console.error(`[issue] ${order.code}: ${describeError(err)}`);
    await queueNotice(orderId, "issue-delay", issueDelayNotice(order.code));
    return definite ? "failed" : "unknown";
  }
}

/** Quá hạn giữ chỗ bao lâu thì ghi hết hạn dù lệnh hủy trên hãng lỗi. */
export const EXPIRE_GRACE_MS = 60 * 60_000;

/** Hủy các chỗ giữ sắp hết hạn (trước 15 phút) để không bị hãng phạt hay giữ chỗ ảo. */
export async function expireHolds(now = new Date(), marginMs = 15 * 60_000): Promise<number> {
  const due = await db().flightOrder.findMany({
    where: {
      status: ORDER_STATUS.held,
      holdExpiresAt: { lte: new Date(now.getTime() + marginMs) },
      // Đơn mẫu tạo bằng lệnh seed giữ nguyên trạng thái để UX/UI xem.
      NOT: { mode: "mock", contactEmail: { contains: "giu-trangthai" } },
    },
    select: { id: true, code: true, holdExpiresAt: true },
    orderBy: { holdExpiresAt: "asc" },
    take: 50,
  });
  let done = 0;
  for (const o of due) {
    try {
      await cancelHold(o.id, ORDER_STATUS.expired);
      done++;
    } catch (err) {
      console.error(`[expire-holds] ${o.code}: ${describeError(err)}`);
      // Hủy trên hãng lỗi mãi: quá hạn giữ 1 giờ thì hãng đã tự nhả chỗ, ghi hết hạn để không thử lại vô hạn.
      if (o.holdExpiresAt && now.getTime() - o.holdExpiresAt.getTime() > EXPIRE_GRACE_MS) {
        const r = await db().flightOrder.updateMany({
          where: { id: o.id, status: ORDER_STATUS.held },
          data: { status: ORDER_STATUS.expired, lastError: `Quá hạn giữ chỗ, hủy trên hãng lỗi: ${describeError(err)}`.slice(0, 500) },
        });
        if (r.count) {
          await queueNotice(o.id, "expired", expiredNotice(o.code));
          done++;
        }
      }
    }
  }
  return done;
}

// ---- Chống giữ chỗ ảo ----

/** Tối đa chỗ đang giữ cùng lúc, và số lần giữ chỗ trong 24 giờ, cho mỗi email hoặc số điện thoại. */
export const HOLD_QUOTA = { active: 2, perDay: 6 };

/**
 * Lý do từ chối giữ chỗ mới cho người liên hệ này, hoặc null nếu được giữ.
 * Giữ chỗ ảo làm hãng khóa chỗ thật và có thể bị phạt, nên giới hạn theo cả email lẫn số điện thoại
 * (đổi IP không lách được).
 */
export async function holdQuotaBlocker(email: string, phone: string, now = new Date()): Promise<string | null> {
  const who = { OR: [{ contactEmail: { equals: email, mode: "insensitive" as const } }, { contactPhone: phone }] };
  const [active, today] = await Promise.all([
    db().flightOrder.count({
      where: {
        AND: [
          who,
          // Đơn kẹt ở bước giữ chỗ quá 10 phút đã được báo đối soát, không chặn khách đặt lại.
          { OR: [{ status: ORDER_STATUS.held }, { status: ORDER_STATUS.holdPending, createdAt: { gte: new Date(now.getTime() - 10 * 60_000) } }] },
        ],
      },
    }),
    db().flightOrder.count({ where: { ...who, createdAt: { gte: new Date(now.getTime() - 86_400_000) } } }),
  ]);
  if (active >= HOLD_QUOTA.active) {
    return `Bạn đang có ${active} chỗ giữ chưa thanh toán. Vui lòng thanh toán hoặc hủy bớt trước khi giữ chỗ mới.`;
  }
  if (today >= HOLD_QUOTA.perDay) return "Bạn đã giữ chỗ nhiều lần trong 24 giờ. Vui lòng liên hệ hỗ trợ nếu cần đặt thêm.";
  return null;
}
