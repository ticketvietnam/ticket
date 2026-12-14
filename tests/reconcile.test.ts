import { afterEach, describe, expect, it } from "vitest";
import { telegramNotifier } from "@/lib/ops/alerts";
import { dayRangeVN, findAnomalies, summarize, toCsv, todayVN, type OrderForCheck, type PaymentRow } from "@/lib/ops/reconcile";

const now = new Date("2026-12-14T10:00:00Z");
const base: OrderForCheck = {
  id: "o1", code: "TVN1", status: "ISSUED", totalAmount: 1000, paidAmount: 1000,
  paidAt: new Date("2026-12-14T09:00:00Z"), issuedAt: new Date("2026-12-14T09:01:00Z"), lastError: null, paidPayments: 1,
};

describe("đơn bất thường", () => {
  it("đơn bình thường không báo", () => {
    expect(findAnomalies([base], now)).toEqual([]);
  });

  it("các trạng thái cần xử lý", () => {
    const types = (o: Partial<OrderForCheck>) => findAnomalies([{ ...base, ...o }], now).map((a) => a.type);
    expect(types({ status: "REFUND_NEEDED" })).toEqual(["REFUND_NEEDED"]);
    expect(types({ status: "ISSUE_UNKNOWN" })).toEqual(["ISSUE_UNKNOWN"]);
    expect(types({ status: "ISSUING", issuedAt: new Date("2026-12-14T09:55:00Z") })).toEqual([]);
    expect(types({ status: "ISSUING", issuedAt: new Date("2026-12-14T09:45:00Z") })).toEqual(["ISSUING_STUCK"]);
    expect(types({ status: "PAID", paidAt: new Date("2026-12-14T09:40:00Z") })).toEqual([]);
    expect(types({ status: "PAID", paidAt: new Date("2026-12-14T09:20:00Z") })).toEqual(["PAID_NOT_ISSUED"]);
    expect(types({ paidAmount: 900 })).toEqual(["AMOUNT_MISMATCH"]);
    const pending = { status: "HOLD_PENDING", paidAmount: null, paidAt: null, issuedAt: null, paidPayments: 0 };
    expect(types({ ...pending, createdAt: new Date("2026-12-14T09:57:00Z") })).toEqual([]);
    expect(types({ ...pending, createdAt: new Date("2026-12-14T09:50:00Z") })).toEqual(["HOLD_PENDING_STUCK"]);
    expect(types({ paidPayments: 2 })).toEqual(["DOUBLE_PAYMENT"]);
  });
});

describe("ngày và CSV", () => {
  it("ngày theo giờ Việt Nam", () => {
    expect(todayVN(new Date("2026-12-14T18:30:00Z"))).toBe("2026-12-15");
    expect(dayRangeVN("2026-12-15").from.toISOString()).toBe("2026-12-14T17:00:00.000Z");
    expect(() => dayRangeVN("15/12/2026")).toThrow();
  });

  const row: PaymentRow = {
    paidAt: new Date("2026-12-14T17:30:00Z"), provider: "vnpay", seq: 7, providerTxnId: "=HYPERLINK(1)",
    amount: 1540000, orderCode: "TVN1", bookingCode: "AB,C", orderStatus: "ISSUED", isInternal: false,
  };

  it("tổng theo cổng", () => {
    expect(summarize([row, { ...row, seq: 8 }, { ...row, provider: "payos" }])).toEqual([
      { provider: "payos", count: 1, total: 1540000 },
      { provider: "vnpay", count: 2, total: 3080000 },
    ]);
  });

  it("CSV có BOM, giờ VN, chặn công thức, bọc dấu phẩy", () => {
    const csv = toCsv([row]);
    expect(csv.startsWith("﻿")).toBe(true);
    const line = csv.split("\r\n")[1];
    expect(line).toContain("2026-12-15 00:30:00");
    expect(line).toContain("'=HYPERLINK(1)");
    expect(line).toContain('"AB,C"');
  });
});

describe("Telegram", () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  it("chưa có khóa thì chỉ ghi log", () => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    expect(telegramNotifier()).toBeNull();
  });

  it("lỗi không lộ token", async () => {
    process.env.TELEGRAM_BOT_TOKEN = "123:SECRET";
    process.env.TELEGRAM_CHAT_ID = "-100";
    const fake = (async () => new Response(JSON.stringify({ ok: false, description: "chat not found" }), { status: 400 })) as unknown as typeof fetch;
    const err = await telegramNotifier(fake)!("x").catch((e: Error) => e);
    expect(String(err)).toContain("chat not found");
    expect(String(err)).not.toContain("SECRET");
  });
});
