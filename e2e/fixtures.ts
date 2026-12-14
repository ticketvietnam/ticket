/** Tài khoản chủ chỉ tồn tại trong DB kiểm thử (tạo mới mỗi lần chạy). */
export const E2E_ADMIN = { email: "e2e-owner@ticketvietnam.test", password: "E2e-Mat-Khau-Thu-2026" };

/** Ngày đi cách hôm nay n ngày (giờ Việt Nam), dạng YYYY-MM-DD. */
export function daysFromNow(n: number): string {
  return new Date(Date.now() + 7 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
}
