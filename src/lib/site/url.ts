/** Địa chỉ công khai của trang, đặt lúc build (Dockerfile ARG SITE_URL), dùng cho metadataBase. */
export function siteUrl(): URL {
  const raw = process.env.SITE_URL || process.env.APP_URL || "http://localhost:3000";
  try {
    return new URL(raw);
  } catch {
    return new URL("http://localhost:3000");
  }
}
