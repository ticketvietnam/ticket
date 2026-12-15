/**
 * Dựng nội dung hóa đơn điện tử (hàm thuần, để test).
 * Cách ghi doanh thu của đại lý vé máy bay (chỉ phí dịch vụ, hay toàn bộ tiền vé) do kế toán quyết định:
 * chọn trong cài đặt invoice.mode. Mặc định "service_fee": hóa đơn ghi phí dịch vụ của đơn (bảng ServiceFeeRule).
 */

export const CONSUMER_NAME = "Bán cho người tiêu dùng";

/** Thuế suất GTGT: phần trăm, hoặc KCT (không chịu thuế), KKKNT (không kê khai, tính nộp). */
export const VAT_RATES = ["0", "5", "8", "10", "KCT", "KKKNT"] as const;
export type VatRate = (typeof VAT_RATES)[number];

export type InvoiceConfig = { mode: "service_fee" | "full"; serviceFee: number; vatRate: VatRate };

export type InvoiceLine = {
  name: string;
  unit: string;
  quantity: number;
  /** Đơn giá chưa thuế. */
  unitPrice: number;
  /** Thành tiền chưa thuế. */
  amount: number;
  vatRate: VatRate;
  vatAmount: number;
  /** Tổng gồm thuế. */
  total: number;
};

export type Buyer = {
  type: "PERSONAL" | "COMPANY";
  name: string;
  taxCode?: string | null;
  address?: string | null;
  email: string;
  idNumber?: string | null;
};

/** MST: 10 số, hoặc 10 số + "-" + 3 số (đơn vị phụ thuộc). Cá nhân có thể dùng 12 số CCCD. */
export function validTaxCode(code: string): boolean {
  return /^\d{10}(-\d{3})?$/.test(code) || /^\d{12}$/.test(code);
}

export function validateBuyer(b: Buyer): string[] {
  const errs: string[] = [];
  if (b.type === "COMPANY") {
    if (!b.name || b.name.trim().length < 3) errs.push("Nhập tên đơn vị theo đăng ký thuế.");
    if (!b.taxCode || !validTaxCode(b.taxCode.trim())) errs.push("Mã số thuế không hợp lệ.");
    if (!b.address || b.address.trim().length < 5) errs.push("Nhập địa chỉ theo đăng ký thuế.");
  }
  if (b.idNumber && !/^\d{12}$/.test(b.idNumber.trim())) errs.push("Số định danh cá nhân gồm 12 chữ số.");
  if (!/^\S+@\S+\.\S+$/.test(b.email)) errs.push("Email nhận hóa đơn không hợp lệ.");
  return errs;
}

/** Tách tiền đã gồm thuế thành chưa thuế + thuế (làm tròn đồng). */
export function splitVat(total: number, rate: VatRate): { amount: number; vat: number } {
  const pct = /^\d+$/.test(rate) ? Number(rate) : 0;
  const amount = Math.round(total / (1 + pct / 100));
  return { amount, vat: total - amount };
}

type OrderLike = { code: string; totalAmount: number; serviceFee?: number; refundedAmount?: number; itinerary: unknown };

function routeOf(order: OrderLike): string {
  const j = (order.itinerary as { journeys?: { from: string; to: string }[] })?.journeys ?? [];
  return j.map((x) => `${x.from}-${x.to}`).join(", ");
}

/**
 * Các dòng hóa đơn của đơn, hoặc [] nếu không phải lập (phí dịch vụ 0).
 * Chế độ phí dịch vụ: lấy phí đã thu trên đơn; đơn không có phí thì dùng mức cố định trong cài đặt (cách cũ).
 */
export function invoiceLines(order: OrderLike, cfg: InvoiceConfig): InvoiceLine[] {
  const total = cfg.mode === "full" ? order.totalAmount : order.serviceFee || cfg.serviceFee;
  if (!Number.isInteger(total) || total <= 0) return [];
  const { amount, vat } = splitVat(total, cfg.vatRate);
  const name =
    cfg.mode === "full"
      ? `Vé máy bay ${routeOf(order)} (đơn ${order.code})`
      : `Phí dịch vụ đặt vé máy bay ${routeOf(order)} (đơn ${order.code})`;
  return [{ name, unit: "Lần", quantity: 1, unitPrice: amount, amount, vatRate: cfg.vatRate, vatAmount: vat, total }];
}

export function normalizeBuyer(b: Buyer): Buyer {
  if (b.type === "PERSONAL") {
    return { type: "PERSONAL", name: b.name?.trim() || CONSUMER_NAME, email: b.email.trim(), idNumber: b.idNumber?.trim() || null, address: b.address?.trim() || null };
  }
  return {
    type: "COMPANY",
    name: b.name.trim(),
    taxCode: b.taxCode?.trim() ?? null,
    address: b.address?.trim() ?? null,
    email: b.email.trim(),
  };
}
