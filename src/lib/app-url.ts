/** Địa chỉ gốc của trang (APP_URL), không có "/" cuối. */
export function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
