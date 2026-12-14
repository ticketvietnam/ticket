import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { flagOn } from "@/lib/flag-store";
import { FLAGS } from "@/lib/flags";
import { enqueueNoticeEmail } from "@/lib/email/outbox";
import {
  CONSUMER_NAME,
  invoiceLines,
  normalizeBuyer,
  validateBuyer,
  VAT_RATES,
  type Buyer,
  type InvoiceConfig,
  type VatRate,
} from "./build";
import { invoiceProvider, mockInvoiceProvider, type InvoiceProvider } from "./provider";

export const INVOICE_SETTING = { mode: "invoice.mode", serviceFee: "invoice.serviceFee", vatRate: "invoice.vatRate", delay: "invoice.delayMinutes" };

/** Khách có thể nhập thông tin công ty tới khi hóa đơn được lập: mặc định 60 phút sau khi xuất vé. */
const DEFAULT_DELAY_MIN = 60;
const MAX_ATTEMPTS = 5;

export class InvoiceError extends Error {
  name = "InvoiceError";
}

export async function invoiceConfig(): Promise<InvoiceConfig & { delayMinutes: number }> {
  const rows = await db().appSetting.findMany({ where: { key: { startsWith: "invoice." } } });
  const get = (k: string) => rows.find((r) => r.key === k)?.value;
  const fee = Number(get(INVOICE_SETTING.serviceFee) ?? 0);
  const delay = Number(get(INVOICE_SETTING.delay) ?? DEFAULT_DELAY_MIN);
  const vat = get(INVOICE_SETTING.vatRate) as VatRate | undefined;
  return {
    mode: get(INVOICE_SETTING.mode) === "full" ? "full" : "service_fee",
    serviceFee: Number.isInteger(fee) && fee > 0 ? fee : 0,
    vatRate: vat && (VAT_RATES as readonly string[]).includes(vat) ? vat : "8",
    delayMinutes: Number.isFinite(delay) && delay >= 0 ? delay : DEFAULT_DELAY_MIN,
  };
}

/** Trạng thái đơn còn cho khách nhập/sửa thông tin xuất hóa đơn. */
const BUYER_EDITABLE = ["PAID", "ISSUING", "ISSUED", "ISSUE_UNKNOWN"];

/** Khách nhập thông tin xuất hóa đơn (công ty hoặc cá nhân) trước khi hóa đơn được lập. */
export async function saveBuyer(orderId: string, input: Buyer): Promise<void> {
  const buyer = normalizeBuyer(input);
  const errs = validateBuyer(buyer);
  if (errs.length) throw new InvoiceError(errs.join(" "));
  const order = await db().flightOrder.findUniqueOrThrow({ where: { id: orderId }, include: { invoice: true } });
  if (!BUYER_EDITABLE.includes(order.status)) throw new InvoiceError("Đơn chưa thanh toán hoặc đã hủy, chưa lập hóa đơn.");
  if (order.invoice && order.invoice.status !== "PENDING") throw new InvoiceError("Hóa đơn đã được lập, liên hệ hỗ trợ nếu cần điều chỉnh.");
  const data = {
    buyerType: buyer.type,
    buyerName: buyer.name,
    buyerTaxCode: buyer.taxCode ?? null,
    buyerAddress: buyer.address ?? null,
    buyerEmail: buyer.email,
    buyerIdNumber: buyer.idNumber ?? null,
  };
  // Cập nhật có điều kiện: không đè lên hóa đơn worker vừa lập.
  if (order.invoice) {
    const r = await db().eInvoice.updateMany({ where: { id: order.invoice.id, status: "PENDING" }, data });
    if (r.count === 0) throw new InvoiceError("Hóa đơn vừa được lập, liên hệ hỗ trợ nếu cần điều chỉnh.");
  } else {
    await db().eInvoice.create({ data: { orderId, ...data, lines: [], totalAmount: 0 } });
  }
}

/** Đơn đã xuất vé đủ lâu mà chưa có bản ghi hóa đơn: tạo bản ghi mặc định "Bán cho người tiêu dùng". */
async function createMissing(now: Date, delayMinutes: number): Promise<void> {
  const before = new Date(now.getTime() - delayMinutes * 60_000);
  const orders = await db().flightOrder.findMany({
    where: { status: "ISSUED", issuedAt: { lte: before }, invoice: null },
    select: { id: true, contactEmail: true },
    take: 100,
  });
  if (!orders.length) return;
  await db().eInvoice.createMany({
    data: orders.map((o) => ({ orderId: o.id, buyerName: CONSUMER_NAME, buyerEmail: o.contactEmail, lines: [], totalAmount: 0 })),
    skipDuplicates: true,
  });
}

/**
 * Worker: lập hóa đơn cho các đơn đã xuất vé quá thời gian chờ.
 * - Đơn nội bộ: SKIPPED. Đơn dữ liệu mẫu: lập bằng nhà cung cấp thử, không cần công tắc.
 * - Đơn thật: cần công tắc invoice.issue và INVOICE_PROVIDER; phí bằng 0 thì SKIPPED.
 */
export async function issuePendingInvoices(now = new Date(), provider: InvoiceProvider | null = invoiceProvider()): Promise<number> {
  const cfg = await invoiceConfig();
  await createMissing(now, cfg.delayMinutes);
  const before = new Date(now.getTime() - cfg.delayMinutes * 60_000);
  const pending = await db().eInvoice.findMany({
    where: { status: "PENDING", order: { status: "ISSUED", issuedAt: { lte: before } } },
    include: { order: true },
    orderBy: { createdAt: "asc" },
    take: 20,
  });
  const live = await flagOn(FLAGS.invoiceIssue);
  let issued = 0;
  for (const inv of pending) {
    const o = inv.order;
    if (o.isInternal) {
      await db().eInvoice.update({ where: { id: inv.id }, data: { status: "SKIPPED", lastError: "Đơn nội bộ" } });
      continue;
    }
    const lines = invoiceLines(o, cfg);
    if (!lines.length) {
      await db().eInvoice.update({ where: { id: inv.id }, data: { status: "SKIPPED", lastError: "Phí dịch vụ = 0, không lập hóa đơn" } });
      continue;
    }
    const use = o.mode === "mock" ? mockInvoiceProvider : live ? provider : null;
    if (!use) {
      const why = live ? "Chưa cấu hình INVOICE_PROVIDER" : "Công tắc lập hóa đơn đang tắt";
      if (inv.lastError !== why) await db().eInvoice.update({ where: { id: inv.id }, data: { lastError: why } });
      continue;
    }
    const totalAmount = lines.reduce((s, l) => s + l.total, 0);
    try {
      const r = await use.issue({
        key: inv.id,
        buyer: {
          type: inv.buyerType,
          name: inv.buyerName,
          taxCode: inv.buyerTaxCode,
          address: inv.buyerAddress,
          email: inv.buyerEmail,
          idNumber: inv.buyerIdNumber,
        },
        lines,
        totalAmount,
      });
      await db().$transaction(async (tx) => {
        await tx.eInvoice.update({
          where: { id: inv.id },
          data: {
            status: "ISSUED",
            lines: lines as unknown as Prisma.InputJsonValue,
            totalAmount,
            provider: r.provider,
            providerInvoiceNo: r.invoiceNo,
            lookupCode: r.lookupCode,
            lookupUrl: r.lookupUrl,
            issuedAt: new Date(),
            lastError: null,
          },
        });
        await enqueueNoticeEmail(tx, o.id, `invoice:${inv.id}`, {
          subject: `Hóa đơn điện tử đơn ${o.code}`,
          intro: `Hóa đơn điện tử cho đơn ${o.code} đã được lập.`,
          lines: [
            {
              title: "Hóa đơn",
              items: [`Số: ${r.invoiceNo}`, `Mã tra cứu: ${r.lookupCode}`, ...(r.lookupUrl ? [`Tra cứu tại: ${r.lookupUrl}`] : [])],
            },
          ],
        });
      });
      issued++;
    } catch (err) {
      const attempts = inv.attempts + 1;
      await db().eInvoice.update({
        where: { id: inv.id },
        data: { attempts, status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING", lastError: (err instanceof Error ? err.message : String(err)).slice(0, 500) },
      });
    }
  }
  return issued;
}

/** Đánh dấu hóa đơn cần điều chỉnh khi đơn được hoàn tiền sau khi đã lập hóa đơn. */
export async function flagAdjustments(): Promise<number> {
  const r = await db().eInvoice.updateMany({
    where: { status: "ISSUED", needsAdjustment: false, order: { refundedAmount: { gt: 0 } } },
    data: { needsAdjustment: true },
  });
  return r.count;
}

/** Hóa đơn chưa lập mà đơn đã hoàn/hủy: không lập nữa. */
export async function skipCancelled(): Promise<number> {
  const r = await db().eInvoice.updateMany({
    where: { status: "PENDING", order: { status: { in: ["REFUNDED", "REFUND_NEEDED", "CANCELLED", "EXPIRED"] } } },
    data: { status: "SKIPPED", lastError: "Đơn đã hoàn/hủy trước khi lập hóa đơn" },
  });
  return r.count;
}
