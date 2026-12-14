import { describe, expect, it } from "vitest";
import { createPayment, issueOrder, markPaid, type IssueGate } from "@/lib/booking/orders";
import { createRequest, quoteRequest, recordRefund, respondQuote } from "@/lib/booking/aftersales";
import { db } from "@/lib/db";
import { flagAdjustments, issuePendingInvoices, saveBuyer } from "@/lib/invoice";
import type { InvoiceProvider } from "@/lib/invoice/provider";
import { heldOrder } from "./helpers";

const gate: IssueGate = { flagOn: true, dailyLimit: 5, maxAmount: 10_000_000, issuedToday: 0 };
const later = () => new Date(Date.now() + 2 * 3_600_000);

async function setFee(fee: number) {
  await db().appSetting.createMany({ data: [{ key: "invoice.serviceFee", value: String(fee) }, { key: "invoice.vatRate", value: "8" }] });
}

async function issued(opts: { live?: boolean } = {}) {
  const o = await heldOrder();
  const p = await createPayment(o.id, "vnpay");
  await markPaid(p.seq, p.amount, "T", {});
  await issueOrder(o.id, gate);
  if (opts.live) await db().flightOrder.update({ where: { id: o.id }, data: { mode: "live" } });
  return o;
}

describe("hóa đơn điện tử trên DB", () => {
  it("đơn mẫu: khách nhập MST, worker lập bằng bản thử và gửi email", async () => {
    await setFee(54_000);
    const o = await issued();
    await saveBuyer(o.id, { type: "COMPANY", name: "Công ty TNHH A", taxCode: "0312345678", address: "1 Lê Lợi, Q1, TP.HCM", email: "kt@a.vn" });
    expect(await issuePendingInvoices(new Date())).toBe(0); // chưa hết thời gian chờ
    expect(await issuePendingInvoices(later())).toBe(1);
    const inv = await db().eInvoice.findUniqueOrThrow({ where: { orderId: o.id } });
    expect(inv).toMatchObject({ status: "ISSUED", buyerTaxCode: "0312345678", totalAmount: 54_000, provider: "mock" });
    expect(await db().emailOutbox.count({ where: { orderId: o.id, kind: { startsWith: "invoice:" } } })).toBe(1);
    await expect(saveBuyer(o.id, { type: "PERSONAL", name: "", email: "x@y.vn" })).rejects.toThrow(/đã được lập/);
  });

  it("không nhập thông tin: ghi Bán cho người tiêu dùng", async () => {
    await setFee(54_000);
    const o = await issued();
    await issuePendingInvoices(later());
    const inv = await db().eInvoice.findUniqueOrThrow({ where: { orderId: o.id } });
    expect(inv.buyerName).toBe("Bán cho người tiêu dùng");
    expect(inv.status).toBe("ISSUED");
  });

  it("đơn thật: cần công tắc và nhà cung cấp; phí 0 thì không lập", async () => {
    const calls: string[] = [];
    const fake: InvoiceProvider = { name: "fake", issue: async (d) => (calls.push(d.key), { provider: "fake", invoiceNo: "1", lookupCode: "X", lookupUrl: null }) };
    const o = await issued({ live: true });
    await issuePendingInvoices(later(), fake);
    expect((await db().eInvoice.findUniqueOrThrow({ where: { orderId: o.id } })).status).toBe("SKIPPED");

    await db().appSetting.deleteMany();
    await setFee(54_000);
    const o2 = await issued({ live: true });
    await issuePendingInvoices(later(), fake);
    expect((await db().eInvoice.findUniqueOrThrow({ where: { orderId: o2.id } })).lastError).toMatch(/công tắc/i);
    await db().featureFlag.create({ data: { key: "invoice.issue", enabled: true } });
    expect(await issuePendingInvoices(later(), fake)).toBe(1);
    expect(calls).toHaveLength(1);
  });

  it("hoàn tiền sau khi lập: đánh dấu cần điều chỉnh", async () => {
    await setFee(54_000);
    const o = await issued();
    await issuePendingInvoices(later());
    const r = await createRequest(o.id, "REFUND", "Hoàn giúp tôi");
    const amount = await quoteRequest(r.id, { airlineAmount: 500_000, airlineFee: 0, serviceFee: 0 }, "", "nv");
    await respondQuote(o.id, r.id, true);
    await recordRefund({ orderId: o.id, requestId: r.id, amount, method: "bank", reference: "R", by: "chu" });
    expect(await flagAdjustments()).toBe(1);
  });
});
