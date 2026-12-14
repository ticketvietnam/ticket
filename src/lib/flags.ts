/**
 * Công tắc tính năng. Mặc định mọi công tắc đều TẮT: tính năng mới lên server
 * ở trạng thái tắt, thử bằng tài khoản nội bộ rồi mới bật trong trang quản trị.
 */
export const FLAGS = {
  /** Mở tìm chuyến bay cho khách (gọi Tripota search, không mất tiền). */
  flightSearch: "flight.search",
  /** Gọi Tripota book với autoIssue=false (giữ chỗ, không mất tiền). */
  tripotaBook: "tripota.book",
  /** Gọi Tripota issueticket (trừ tiền thật). Chỉ chủ doanh nghiệp được bật. */
  tripotaIssue: "tripota.issue",
  /** Nhận thanh toán thật thay vì sandbox. */
  paymentLive: "payment.live",
  /** Tự lập hóa đơn điện tử cho đơn thật qua INVOICE_PROVIDER. Chỉ chủ doanh nghiệp được bật. */
  invoiceIssue: "invoice.issue",
  /** Mở phân hệ du thuyền cho khách. */
  moduleCruise: "module.du-thuyen",
  /** Mở phân hệ tham quan cho khách. */
  moduleAttraction: "module.tham-quan",
} as const;

export type FlagKey = (typeof FLAGS)[keyof typeof FLAGS];

export function isFlagKey(value: string): value is FlagKey {
  return (Object.values(FLAGS) as string[]).includes(value);
}

/** Đọc trạng thái công tắc từ bảng FeatureFlag; thiếu bản ghi = tắt. */
export async function isEnabled(
  key: FlagKey,
  read: (key: string) => Promise<{ enabled: boolean } | null>,
): Promise<boolean> {
  const row = await read(key);
  return row?.enabled ?? false;
}

/** Mô tả hiển thị trong trang quản trị. ownerOnly: chỉ tài khoản owner được bật/tắt. */
export const FLAG_INFO: Record<FlagKey, { label: string; ownerOnly: boolean }> = {
  "flight.search": { label: "Mở tìm chuyến bay cho khách", ownerOnly: false },
  "tripota.book": { label: "Giữ chỗ Tripota (autoIssue=false, không mất tiền)", ownerOnly: false },
  "tripota.issue": { label: "Xuất vé Tripota (TRỪ TIỀN THẬT)", ownerOnly: true },
  "payment.live": { label: "Nhận thanh toán thật", ownerOnly: true },
  "invoice.issue": { label: "Tự lập hóa đơn điện tử (gửi cơ quan thuế)", ownerOnly: true },
  "module.du-thuyen": { label: "Mở phân hệ du thuyền", ownerOnly: false },
  "module.tham-quan": { label: "Mở phân hệ tham quan", ownerOnly: false },
};
