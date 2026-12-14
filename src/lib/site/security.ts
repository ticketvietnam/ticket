/**
 * Header bảo mật cho mọi phản hồi (gắn trong src/proxy.ts).
 * Link đơn và link thanh toán chứa mã truy cập (?t=...), nên các trang đó không gửi Referer
 * ra ngoài (cổng thanh toán, trang hãng), tránh lộ mã truy cập.
 */
const TOKEN_PATHS = ["/ve-may-bay/don", "/ve-may-bay/thanh-toan-thu", "/api/payments"];

export function securityHeaders(pathname: string, https: boolean): Record<string, string> {
  const tokenPage = TOKEN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const h: Record<string, string> = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
    "Referrer-Policy": tokenPage ? "no-referrer" : "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "Cross-Origin-Opener-Policy": "same-origin",
  };
  if (https) h["Strict-Transport-Security"] = "max-age=31536000";
  if (tokenPage || pathname.startsWith("/quan-tri")) h["Cache-Control"] = "no-store";
  return h;
}
