import { db } from "@/lib/db";

/**
 * Thông tin doanh nghiệp bắt buộc công khai trên website TMĐT (Luật TMĐT 122/2025, NĐ 248/2026).
 * Lưu trong AppSetting (khóa business.*), chủ doanh nghiệp sửa ở /quan-tri/doanh-nghiep.
 * Trường nào chưa điền thì trang hiện "Đang cập nhật", không bao giờ tự bịa.
 */
export const BUSINESS_FIELDS = [
  { name: "legalName", label: "Tên doanh nghiệp (theo ĐKKD)" },
  { name: "brandName", label: "Tên thương mại / website" },
  { name: "taxCode", label: "Mã số doanh nghiệp / mã số thuế" },
  { name: "licenseInfo", label: "Nơi cấp, ngày cấp ĐKKD" },
  { name: "address", label: "Địa chỉ trụ sở" },
  { name: "representative", label: "Người đại diện theo pháp luật" },
  { name: "phone", label: "Điện thoại / hotline" },
  { name: "email", label: "Email liên hệ, khiếu nại" },
  { name: "supportHours", label: "Giờ hỗ trợ" },
  { name: "dpoContact", label: "Đầu mối bảo vệ dữ liệu cá nhân (email)" },
  { name: "moitNoticeUrl", label: "Link xác nhận thông báo website với Bộ Công Thương" },
] as const;

export type BusinessField = (typeof BUSINESS_FIELDS)[number]["name"];
export type BusinessInfo = Record<BusinessField, string>;

export const businessKey = (name: BusinessField) => `business.${name}`;

export const EMPTY_BUSINESS: BusinessInfo = Object.fromEntries(BUSINESS_FIELDS.map((f) => [f.name, ""])) as BusinessInfo;

export function toBusinessInfo(rows: { key: string; value: string }[]): BusinessInfo {
  const info: BusinessInfo = { ...EMPTY_BUSINESS };
  for (const f of BUSINESS_FIELDS) {
    const row = rows.find((r) => r.key === businessKey(f.name));
    if (row) info[f.name] = row.value.trim();
  }
  return info;
}

export async function getBusinessInfo(): Promise<BusinessInfo> {
  const rows = await db().appSetting.findMany({ where: { key: { startsWith: "business." } } });
  return toBusinessInfo(rows);
}

/** Các trường bắt buộc còn thiếu (để nhắc trong trang quản trị). */
export function missingBusinessFields(info: BusinessInfo): string[] {
  const required: BusinessField[] = ["legalName", "taxCode", "address", "phone", "email"];
  return BUSINESS_FIELDS.filter((f) => required.includes(f.name) && !info[f.name]).map((f) => f.label);
}

/** Chỉ chấp nhận link https tới trang của Bộ Công Thương. */
export function safeMoitUrl(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /(^|\.)online\.gov\.vn$|(^|\.)moit\.gov\.vn$/.test(u.hostname) ? u.toString() : null;
  } catch {
    return null;
  }
}
