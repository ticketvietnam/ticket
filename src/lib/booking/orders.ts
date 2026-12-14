import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import {
  cancelBooking,
  holdOffer,
  publicMessage,
  retrieveBooking,
  type StoredOffer,
} from "@/lib/tripota";
import { describeError } from "@/lib/tripota/client";
import { toTripotaContacts, toTripotaPassengers, type ContactInput, type PassengerInput } from "./passengers";

export const ORDER_STATUS = {
  holdPending: "HOLD_PENDING",
  held: "HELD",
  holdFailed: "HOLD_FAILED",
  cancelled: "CANCELLED",
  expired: "EXPIRED",
} as const;

export const STATUS_LABEL: Record<string, string> = {
  HOLD_PENDING: "Đang giữ chỗ",
  HELD: "Đã giữ chỗ, chờ thanh toán",
  HOLD_FAILED: "Giữ chỗ không thành công",
  CANCELLED: "Đã hủy",
  EXPIRED: "Hết hạn giữ chỗ",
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
  const order = await db().flightOrder.create({
    data: {
      code: newOrderCode(),
      status: ORDER_STATUS.holdPending,
      mode: entry.mode,
      system: entry.system,
      totalAmount: Math.round(entry.checkedTotal ?? entry.offer.totalPrice),
      currency: entry.offer.currency,
      itinerary: entry.offer as unknown as Prisma.InputJsonValue,
      contactName: contact.name,
      contactEmail: contact.email,
      contactPhone: contact.phone,
      passengers: passengers as unknown as Prisma.InputJsonValue,
      isInternal,
      accessHash: hashAccess(token),
    },
  });

  try {
    const result = await holdOffer(entry, { ...toTripotaContacts(contact), passengers: toTripotaPassengers(passengers) });
    await db().flightOrder.update({
      where: { id: order.id },
      data: {
        status: ORDER_STATUS.held,
        bookingCode: result.bookingCode,
        totalAmount: result.totalAmount,
        holdExpiresAt: result.expiresAt,
      },
    });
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
  } catch (err) {
    await db().flightOrder.update({ where: { id: orderId }, data: { lastError: `Hủy lỗi: ${describeError(err)}` } });
    throw err;
  }
}

/** Đọc lại trạng thái từ Tripota; chỗ đã bị hãng hủy thì cập nhật đơn. */
export async function refreshHold(orderId: string): Promise<void> {
  const order = await db().flightOrder.findUniqueOrThrow({ where: { id: orderId } });
  if (!order.bookingCode) return;
  const r = await retrieveBooking(order.mode, order.system, order.bookingCode);
  const data: Prisma.FlightOrderUpdateInput = { lastError: null };
  if (r.expiresAt) data.holdExpiresAt = r.expiresAt;
  if (r.bookingStatus === "CANCELED" && order.status === ORDER_STATUS.held) data.status = ORDER_STATUS.cancelled;
  await db().flightOrder.update({ where: { id: orderId }, data });
}

/** Hủy các chỗ giữ sắp hết hạn (trước 15 phút) để không bị hãng phạt hay giữ chỗ ảo. */
export async function expireHolds(now = new Date(), marginMs = 15 * 60_000): Promise<number> {
  const due = await db().flightOrder.findMany({
    where: { status: ORDER_STATUS.held, holdExpiresAt: { lte: new Date(now.getTime() + marginMs) } },
    select: { id: true, code: true },
    take: 50,
  });
  let done = 0;
  for (const o of due) {
    try {
      await cancelHold(o.id, ORDER_STATUS.expired);
      done++;
    } catch (err) {
      console.error(`[expire-holds] ${o.code}: ${describeError(err)}`);
    }
  }
  return done;
}
