/**
 * Vai trò tài khoản quản trị và quyền theo nhóm việc. Thao tác tiền (xác nhận chuyển khoản, hoàn tiền,
 * duyệt xuất vé vượt hạn mức, chính sách phí, hóa đơn) vẫn chỉ dành cho Chủ, kiểm tra riêng ở từng chỗ.
 */
export const ROLES = ["owner", "admin", "accountant", "support"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = { owner: "Chủ", admin: "Quản trị", accountant: "Kế toán", support: "CSKH" };
export const ROLE_HINT: Record<Role, string> = {
  owner: "toàn quyền, thao tác tiền",
  admin: "vận hành đơn, công tắc; không thao tác tiền",
  accountant: "chỉ xem đơn, số liệu, đối soát, hóa đơn và xuất CSV",
  support: "xem đơn, xử lý yêu cầu đổi/hoàn; không xem số liệu tiền",
};

/**
 * ops: thao tác đơn (hủy giữ chỗ, kiểm tra lại, đóng đơn kẹt, xuất lại vé).
 * requests: báo phí, từ chối, hoàn tất yêu cầu đổi/hoàn.
 * finance: xem số liệu, đối soát, hóa đơn, vé xuất, phí dịch vụ, giá nhập/lãi của đơn, xuất CSV.
 * system: công tắc, hạn mức, nhật ký, hộp thư, dữ liệu mẫu, thông tin doanh nghiệp, mẫu email.
 */
export type Capability = "ops" | "requests" | "finance" | "system";

const MATRIX: Record<Capability, readonly Role[]> = {
  ops: ["owner", "admin"],
  requests: ["owner", "admin", "support"],
  finance: ["owner", "admin", "accountant"],
  system: ["owner", "admin"],
};

export function toRole(v: unknown): Role {
  return (ROLES as readonly unknown[]).includes(v) ? (v as Role) : "support";
}

export function can(who: { role: string } | null | undefined, cap: Capability): boolean {
  return !!who && MATRIX[cap].includes(toRole(who.role));
}
