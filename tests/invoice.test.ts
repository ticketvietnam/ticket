import { describe, expect, it } from "vitest";
import { CONSUMER_NAME, invoiceLines, normalizeBuyer, splitVat, validateBuyer, validTaxCode } from "@/lib/invoice/build";
import { invoiceProvider } from "@/lib/invoice/provider";

const order = { code: "TVNABC123", totalAmount: 1_500_000, itinerary: { journeys: [{ from: "HAN", to: "SGN" }] } };

describe("hóa đơn điện tử", () => {
  it("tách thuế từ tiền đã gồm thuế", () => {
    expect(splitVat(108_000, "8")).toEqual({ amount: 100_000, vat: 8_000 });
    expect(splitVat(50_000, "KCT")).toEqual({ amount: 50_000, vat: 0 });
  });
  it("chỉ phí dịch vụ: phí 0 thì không lập", () => {
    expect(invoiceLines(order, { mode: "service_fee", serviceFee: 0, vatRate: "8" })).toEqual([]);
    const [l] = invoiceLines(order, { mode: "service_fee", serviceFee: 54_000, vatRate: "8" });
    expect(l).toMatchObject({ amount: 50_000, vatAmount: 4_000, total: 54_000 });
    expect(l.name).toContain("Phí dịch vụ đặt vé máy bay HAN-SGN");
  });
  it("toàn bộ tiền vé", () => {
    const [l] = invoiceLines(order, { mode: "full", serviceFee: 0, vatRate: "10" });
    expect(l.total).toBe(1_500_000);
    expect(l.name).toContain("Vé máy bay");
  });
  it("mã số thuế và người mua", () => {
    expect(validTaxCode("0312345678")).toBe(true);
    expect(validTaxCode("0312345678-001")).toBe(true);
    expect(validTaxCode("12345")).toBe(false);
    expect(validateBuyer({ type: "COMPANY", name: "Cty A", taxCode: "1", address: "", email: "a@b.vn" })).toHaveLength(2);
    expect(normalizeBuyer({ type: "PERSONAL", name: " ", email: "a@b.vn" }).name).toBe(CONSUMER_NAME);
  });
  it("chưa cấu hình nhà cung cấp thì không lập đơn thật", () => {
    expect(invoiceProvider({})).toBeNull();
    expect(invoiceProvider({ INVOICE_PROVIDER: "mock" })?.name).toBe("mock");
  });
});
