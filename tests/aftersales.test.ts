import { describe, expect, it } from "vitest";
import { allowedKinds, quoteAmountFor } from "@/lib/booking/aftersales";

describe("sau bán", () => {
  it("hoàn: khách nhận = hãng hoàn − phí hãng − phí DV, không âm", () => {
    expect(quoteAmountFor("REFUND", { airlineAmount: 2_000_000, airlineFee: 300_000, serviceFee: 50_000 })).toBe(1_650_000);
    expect(quoteAmountFor("REFUND", { airlineAmount: 100_000, airlineFee: 300_000, serviceFee: 0 })).toBe(0);
  });
  it("đổi: khách trả = chênh lệch + phí hãng + phí DV", () => {
    expect(quoteAmountFor("CHANGE", { airlineAmount: 200_000, airlineFee: 350_000, serviceFee: 50_000 })).toBe(600_000);
  });
  it("từ chối số âm hoặc lẻ", () => {
    expect(() => quoteAmountFor("CHANGE", { airlineAmount: -1, airlineFee: 0, serviceFee: 0 })).toThrow();
    expect(() => quoteAmountFor("CHANGE", { airlineAmount: 1.5, airlineFee: 0, serviceFee: 0 })).toThrow();
  });
  it("loại yêu cầu theo trạng thái đơn", () => {
    expect(allowedKinds("ISSUED")).toContain("REFUND");
    expect(allowedKinds("REFUND_NEEDED")).toEqual(["OTHER"]);
    expect(allowedKinds("HELD")).toEqual([]);
  });
});
