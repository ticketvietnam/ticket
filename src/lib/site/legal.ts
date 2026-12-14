/** Các trang pháp lý bắt buộc của website TMĐT, liên kết ở chân mọi trang. */
export const LEGAL_PAGES = [
  { href: "/dieu-khoan-su-dung", title: "Điều khoản sử dụng" },
  { href: "/chinh-sach-bao-mat", title: "Chính sách bảo mật" },
  { href: "/chinh-sach-doi-hoan-ve", title: "Đổi, hủy và hoàn vé" },
  { href: "/chinh-sach-thanh-toan", title: "Thanh toán và giao vé" },
  { href: "/giai-quyet-khieu-nai", title: "Giải quyết khiếu nại" },
  { href: "/thong-tin-doanh-nghiep", title: "Thông tin doanh nghiệp" },
] as const;

/** Ngày cập nhật nội dung các trang pháp lý, đổi khi sửa nội dung. */
export const LEGAL_UPDATED = "14/12/2026";
