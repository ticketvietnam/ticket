import { randomBytes } from "node:crypto";
import type { InvoiceLine } from "./build";

export type InvoiceDraft = {
  /** Khóa chống lập trùng ở phía nhà cung cấp. */
  key: string;
  buyer: { type: string; name: string; taxCode: string | null; address: string | null; email: string; idNumber: string | null };
  lines: InvoiceLine[];
  totalAmount: number;
};

export type IssuedInvoice = { provider: string; invoiceNo: string; lookupCode: string; lookupUrl: string | null };

/**
 * Cổng tới phần mềm hóa đơn điện tử (MISA meInvoice, Viettel S-Invoice, VNPT, EasyInvoice...).
 * Chưa chọn nhà cung cấp: chỉ có bản thử "mock" cho đơn dữ liệu mẫu. Thêm nhà cung cấp thật bằng một
 * hàm cùng chữ ký và đăng ký trong invoiceProvider().
 */
export type InvoiceProvider = { name: string; issue(draft: InvoiceDraft): Promise<IssuedInvoice> };

export const mockInvoiceProvider: InvoiceProvider = {
  name: "mock",
  async issue() {
    const n = String(Date.now() % 10_000_000).padStart(7, "0");
    return { provider: "mock", invoiceNo: `THU-${n}`, lookupCode: randomBytes(5).toString("hex").toUpperCase(), lookupUrl: null };
  },
};

/** Nhà cung cấp theo INVOICE_PROVIDER. null = chưa cấu hình (hóa đơn đơn thật chờ, không lập). */
export function invoiceProvider(env: Record<string, string | undefined> = process.env): InvoiceProvider | null {
  switch (env.INVOICE_PROVIDER) {
    case "mock":
      return mockInvoiceProvider;
    default:
      return null;
  }
}
