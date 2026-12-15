import { appUrl } from "@/lib/app-url";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getEmailLayout } from "./layout";
import { renderNoticeEmail, renderOrderEmail, type EmailKind, type Notice } from "./templates";

type Tx = Prisma.TransactionClient | PrismaClient;

const MAX_ATTEMPTS = 5;

/**
 * Xếp email của một bước đơn vào hộp thư đi. Mỗi (đơn, loại) chỉ một email,
 * nên gọi lặp (IPN gửi lại, worker chạy lại) không gửi trùng.
 */
export function orderLink(order: { code: string; accessToken: string | null }): string | null {
  return order.accessToken ? `${appUrl()}/ve-may-bay/don/${order.code}?t=${encodeURIComponent(order.accessToken)}` : null;
}

/** Trang mặt vé in được (chỉ có khi đơn đã có mã truy cập). */
export function eticketLink(order: { code: string; accessToken: string | null }): string | null {
  return order.accessToken ? `${appUrl()}/ve-may-bay/don/${order.code}/mat-ve?t=${encodeURIComponent(order.accessToken)}` : null;
}

export async function enqueueOrderEmail(tx: Tx, orderId: string, kind: EmailKind): Promise<void> {
  const order = await tx.flightOrder.findUnique({ where: { id: orderId } });
  if (!order) return;
  const link = orderLink(order);
  const mail = renderOrderEmail(kind, order, link, { layout: await getEmailLayout(tx), eticketLink: eticketLink(order) });
  await tx.emailOutbox.createMany({
    data: [{ orderId, kind, to: order.contactEmail, ...mail }],
    skipDuplicates: true,
  });
}

/**
 * Xếp email thông báo. key là loại email duy nhất trong đơn, ví dụ "req:<id>:quoted",
 * để mỗi bước của một yêu cầu chỉ gửi một lần.
 */
export async function enqueueNoticeEmail(
  tx: Tx,
  orderId: string,
  key: string,
  notice: Notice,
  opts: { eticket?: boolean } = {},
): Promise<void> {
  const order = await tx.flightOrder.findUnique({ where: { id: orderId } });
  if (!order) return;
  const mail = renderNoticeEmail(order, notice, orderLink(order), {
    layout: await getEmailLayout(tx),
    eticketLink: opts.eticket ? eticketLink(order) : null,
  });
  await tx.emailOutbox.createMany({
    data: [{ orderId, kind: key, to: order.contactEmail, ...mail }],
    skipDuplicates: true,
  });
}

export type Mailer = (m: { to: string; subject: string; html: string; text: string; idempotencyKey: string }) => Promise<string>;

/** Gửi qua Resend khi có RESEND_API_KEY và EMAIL_FROM; không có thì null (chỉ ghi log). */
export function resendMailer(fetchFn: typeof fetch = fetch): Mailer | null {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return null;
  return async (m) => {
    const res = await fetchFn("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "idempotency-key": m.idempotencyKey },
      body: JSON.stringify({ from, to: [m.to], subject: m.subject, html: m.html, text: m.text, reply_to: process.env.EMAIL_REPLY_TO || undefined }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await res.json().catch(() => null)) as { id?: string; message?: string } | null;
    if (!res.ok || !data?.id) throw new Error(`Resend HTTP ${res.status}: ${data?.message ?? ""}`.trim());
    return data.id;
  };
}

/** Worker: gửi email đang chờ. Lỗi thì thử lại ở lượt sau, tối đa 5 lần. */
export async function sendPendingEmails(mailer: Mailer | null = resendMailer()): Promise<number> {
  const pending = await db().emailOutbox.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: 20,
  });
  let sent = 0;
  for (const m of pending) {
    if (!mailer) {
      console.info(`[email] chưa cấu hình RESEND_API_KEY/EMAIL_FROM, bỏ qua gửi: ${m.kind} → ${m.to} "${m.subject}"`);
      await db().emailOutbox.update({ where: { id: m.id }, data: { status: "LOGGED" } });
      continue;
    }
    try {
      const id = await mailer({ to: m.to, subject: m.subject, html: m.html, text: m.text, idempotencyKey: `${m.id}-${m.resends}` });
      await db().emailOutbox.update({ where: { id: m.id }, data: { status: "SENT", sentAt: new Date(), providerId: id, lastError: null } });
      sent++;
    } catch (err) {
      const attempts = m.attempts + 1;
      await db().emailOutbox.update({
        where: { id: m.id },
        data: {
          attempts,
          status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
          lastError: (err instanceof Error ? err.message : String(err)).slice(0, 500),
        },
      });
    }
  }
  return sent;
}

/** Quản trị: đưa email về hàng chờ để worker gửi lại (với khóa chống trùng mới). */
export async function requeueEmail(id: string): Promise<void> {
  await db().emailOutbox.update({
    where: { id },
    data: { status: "PENDING", attempts: 0, lastError: null, resends: { increment: 1 } },
  });
}
