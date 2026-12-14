/**
 * Công tắc tính năng. Mặc định mọi công tắc đều TẮT: tính năng mới lên server
 * ở trạng thái tắt, thử bằng tài khoản nội bộ rồi mới bật trong trang quản trị.
 */
export const FLAGS = {
  /** Gọi Tripota book với autoIssue=false (giữ chỗ, không mất tiền). */
  tripotaBook: "tripota.book",
  /** Gọi Tripota issueticket (trừ tiền thật). Chỉ chủ doanh nghiệp được bật. */
  tripotaIssue: "tripota.issue",
  /** Nhận thanh toán thật thay vì sandbox. */
  paymentLive: "payment.live",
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
