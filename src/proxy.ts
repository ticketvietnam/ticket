import { NextResponse, type NextRequest } from "next/server";
import { robotsHeader } from "@/lib/site/indexing";
import { securityHeaders } from "@/lib/site/security";

/**
 * Chạy trước mọi trang:
 * - X-Robots-Tag khi tên miền chưa được phép lập chỉ mục (SITE_INDEXABLE), đọc lúc chạy.
 * - Header bảo mật (chống nhúng khung, không lộ mã truy cập qua Referer, HSTS khi chạy https).
 */
export function proxy(request: NextRequest) {
  const res = NextResponse.next();
  const path = request.nextUrl.pathname;
  const tag = robotsHeader(path);
  if (tag) res.headers.set("X-Robots-Tag", tag);
  const https = (process.env.APP_URL ?? "").startsWith("https://");
  for (const [k, v] of Object.entries(securityHeaders(path, https))) res.headers.set(k, v);
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
