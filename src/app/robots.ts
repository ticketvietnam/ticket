import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { appUrl } from "@/lib/app-url";
import { siteIndexable } from "@/lib/site/indexing";

/** Tên miền tạm: chặn toàn bộ. Tên miền chính (SITE_INDEXABLE=true): chỉ chặn trang riêng tư. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  if (!siteIndexable()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/quan-tri", "/api/", "/ve-may-bay/don/", "/ve-may-bay/dat-cho", "/tra-cuu-don"],
    },
    sitemap: `${appUrl()}/sitemap.xml`,
  };
}
