type Env = Record<string, string | undefined>;

/**
 * Cho phép máy tìm kiếm lập chỉ mục hay không. Mặc định KHÔNG: tên miền tạm
 * (ticket.vivagotravel.com) không được lên Google, tránh trùng nội dung khi chuyển sang ticketvietnam.vn.
 * Chỉ bật SITE_INDEXABLE=true trên tên miền chính thức.
 */
export function siteIndexable(env: Env = process.env): boolean {
  return env.SITE_INDEXABLE === "true";
}

/** Những đường dẫn không bao giờ được lập chỉ mục, kể cả trên tên miền chính thức. */
const PRIVATE_PREFIXES = ["/quan-tri", "/api", "/ve-may-bay/don", "/ve-may-bay/dat-cho", "/ve-may-bay/thanh-toan-thu", "/tra-cuu-don"];

export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Giá trị header X-Robots-Tag cho một đường dẫn, hoặc null nếu được lập chỉ mục. */
export function robotsHeader(pathname: string, env: Env = process.env): string | null {
  if (!siteIndexable(env) || isPrivatePath(pathname)) return "noindex, nofollow, noarchive";
  return null;
}
