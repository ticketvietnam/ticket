import { NextResponse, type NextRequest } from "next/server";
import { robotsHeader } from "@/lib/site/indexing";

/**
 * Gắn X-Robots-Tag cho mọi trang khi tên miền chưa được phép lập chỉ mục (SITE_INDEXABLE).
 * Đọc biến môi trường lúc chạy, nên cùng một image dùng được cho tên miền tạm và tên miền chính.
 */
export function proxy(request: NextRequest) {
  const res = NextResponse.next();
  const tag = robotsHeader(request.nextUrl.pathname);
  if (tag) res.headers.set("X-Robots-Tag", tag);
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
