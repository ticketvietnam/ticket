import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/** Nhãn tiếng Việt cho từng mã thao tác (trang /quan-tri/nhat-ky). */
export const AUDIT_LABEL: Record<string, string> = {
  "auth.login": "Đăng nhập",
  "auth.login_failed": "Đăng nhập sai",
  "auth.logout": "Đăng xuất",
  "auth.password_change": "Đổi mật khẩu",
  "admin.create": "Tạo tài khoản",
  "admin.role": "Đổi quyền",
  "admin.disable": "Khóa tài khoản",
  "admin.enable": "Mở khóa tài khoản",
  "admin.reset_password": "Cấp mật khẩu tạm",
  "flag.set": "Bật/tắt công tắc",
  "settings.issue_limits": "Sửa hạn mức xuất vé",
  "settings.business": "Sửa thông tin doanh nghiệp",
  "settings.email": "Sửa đầu/chân email khách",
  "settings.invoice": "Sửa cài đặt hóa đơn",
  "fee.create": "Thêm chính sách phí dịch vụ",
  "fee.update": "Sửa chính sách phí dịch vụ",
  "fee.toggle": "Bật/tắt chính sách phí dịch vụ",
  "fee.delete": "Xóa chính sách phí dịch vụ",
  "order.cancel": "Hủy chỗ giữ",
  "order.close_stuck": "Đóng đơn kẹt giữ chỗ",
  "order.refresh": "Kiểm tra lại đơn",
  "order.manual_payment": "Xác nhận chuyển khoản",
  "order.approve_issue": "Duyệt xuất vé",
  "order.retry_issue": "Xuất vé lại",
  "order.give_up_issue": "Dừng xuất vé",
  "order.export": "Xuất CSV đơn hàng",
  "ticket.export": "Xuất CSV vé",
  "email.resend": "Gửi lại email",
  "request.quote": "Báo phí đổi/hoàn",
  "request.reject": "Từ chối yêu cầu",
  "request.complete": "Hoàn tất yêu cầu",
  "refund.record": "Ghi nhận hoàn tiền",
  "invoice.retry": "Lập lại hóa đơn",
  "invoice.adjusted": "Đánh dấu đã điều chỉnh hóa đơn",
  "demo.action": "Thao tác dữ liệu mẫu",
};

export type AuditEntry = {
  actor: string;
  action: string;
  target?: string | null;
  detail?: Record<string, unknown>;
  ip?: string | null;
};

/**
 * Ghi một dòng nhật ký. Không bao giờ ném lỗi ra ngoài: thao tác chính đã xong thì
 * lỗi ghi nhật ký chỉ in ra log, không làm hỏng yêu cầu của người dùng.
 */
export async function audit(entry: AuditEntry): Promise<void> {
  try {
    await db().auditLog.create({
      data: {
        actor: entry.actor.slice(0, 200),
        action: entry.action.slice(0, 60),
        target: entry.target?.slice(0, 200) ?? null,
        detail: (entry.detail ?? undefined) as Prisma.InputJsonValue | undefined,
        ip: entry.ip?.slice(0, 64) ?? null,
      },
    });
  } catch (err) {
    console.error("[audit] không ghi được nhật ký", entry.action, err);
  }
  console.info(`[audit] ${entry.actor} ${entry.action}${entry.target ? ` ${entry.target}` : ""}`);
}

export type AuditFilter = { action?: string; actor?: string; target?: string; before?: Date };
export const AUDIT_PAGE = 100;

export async function listAudit(f: AuditFilter = {}) {
  return db().auditLog.findMany({
    where: {
      ...(f.action ? { action: f.action } : {}),
      ...(f.actor ? { actor: { contains: f.actor.toLowerCase() } } : {}),
      ...(f.target ? { target: { contains: f.target } } : {}),
      ...(f.before ? { createdAt: { lt: f.before } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: AUDIT_PAGE,
  });
}
