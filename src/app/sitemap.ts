import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { appUrl } from "@/lib/app-url";
import { siteIndexable } from "@/lib/site/indexing";
import { ROUTES, routePath } from "@/lib/flights/routes";
import { LEGAL_PAGES } from "@/lib/site/legal";
import { SILOS } from "@/lib/silos";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  if (!siteIndexable()) return [];
  const base = appUrl();
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    ...SILOS.map((s) => ({ url: `${base}/${s.slug}`, changeFrequency: "daily" as const, priority: 0.9 })),
    ...ROUTES.map((r) => ({ url: `${base}${routePath(r)}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...LEGAL_PAGES.map((p) => ({ url: `${base}${p.href}`, changeFrequency: "yearly" as const, priority: 0.2 })),
  ];
}
