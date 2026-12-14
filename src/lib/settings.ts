import { db } from "@/lib/db";

/** Cài đặt do chủ doanh nghiệp chỉnh. Giá trị mặc định thận trọng. */
export const SETTINGS = {
  /** Số đơn được tự xuất vé mỗi ngày (giờ Việt Nam). Vượt thì chờ duyệt tay. */
  issueDailyLimit: { key: "issue.dailyLimit", label: "Số đơn tự xuất vé mỗi ngày", default: 5 },
  /** Tổng tiền tối đa một đơn được tự xuất vé (VND). */
  issueMaxOrderAmount: { key: "issue.maxOrderAmount", label: "Giá trị tối đa một đơn tự xuất (VND)", default: 10_000_000 },
} as const;

export type SettingName = keyof typeof SETTINGS;

export async function getNumberSetting(name: SettingName): Promise<number> {
  const s = SETTINGS[name];
  const row = await db().appSetting.findUnique({ where: { key: s.key } });
  const n = row ? Number(row.value) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : s.default;
}

/** Đầu ngày hôm nay theo giờ Việt Nam, dạng Date UTC. */
export function startOfTodayVN(now = new Date()): Date {
  const vn = new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
  return new Date(`${vn}T00:00:00+07:00`);
}
