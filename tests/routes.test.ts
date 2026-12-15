import { describe, expect, it } from "vitest";
import { findAirport } from "@/lib/flights/airports";
import {
  distanceKm,
  estimatedMinutes,
  findRoute,
  isUnknownRoutePath,
  minutesLabel,
  relatedRoutes,
  routeFaq,
  routeJsonLd,
  ROUTES,
} from "@/lib/flights/routes";

describe("trang chặng bay", () => {
  it("40 chặng, slug không dấu và không trùng", () => {
    expect(ROUTES).toHaveLength(40);
    expect(new Set(ROUTES.map((r) => r.slug)).size).toBe(40);
    for (const r of ROUTES) expect(r.slug).toMatch(/^[a-z-]+-di-[a-z-]+$/);
    expect(findRoute("ha-noi-di-tp-ho-chi-minh")?.to.code).toBe("SGN");
    expect(findRoute("tp-ho-chi-minh-di-ha-noi")?.from.code).toBe("SGN");
    expect(findRoute("ha-noi-di-paris")).toBeUndefined();
  });

  it("mọi sân bay trong danh mục chặng đều có tọa độ", () => {
    for (const r of ROUTES) expect(distanceKm(r.from, r.to)).toBeGreaterThan(100);
  });

  it("khoảng cách và thời gian bay ước tính hợp lý", () => {
    const km = distanceKm(findAirport("HAN")!, findAirport("SGN")!)!;
    expect(km).toBeGreaterThan(1100);
    expect(km).toBeLessThan(1200);
    expect(estimatedMinutes(km)).toBeGreaterThanOrEqual(110);
    expect(estimatedMinutes(km)).toBeLessThanOrEqual(130);
    expect(minutesLabel(120)).toBe("2 giờ");
    expect(minutesLabel(85)).toBe("1 giờ 25 phút");
    expect(minutesLabel(50)).toBe("50 phút");
    expect(distanceKm(findAirport("HAN")!, findAirport("CDG")!)).toBeUndefined();
  });

  it("liên kết liên quan và JSON-LD", () => {
    const r = findRoute("ha-noi-di-da-nang")!;
    const rel = relatedRoutes(r);
    expect(rel.reverse?.slug).toBe("da-nang-di-ha-noi");
    expect(rel.sameFrom.every((x) => x.from.code === "HAN" && x.slug !== r.slug)).toBe(true);
    expect(rel.sameTo.every((x) => x.to.code === "DAD")).toBe(true);
    const [crumbs, faq] = routeJsonLd(r, "https://x.vn") as unknown as [
      { itemListElement: { item: string }[] },
      { mainEntity: unknown[] },
    ];
    expect(crumbs.itemListElement.at(-1)?.item).toBe("https://x.vn/ve-may-bay/ha-noi-di-da-nang");
    expect(faq.mainEntity).toHaveLength(routeFaq(r).length);
  });

  it("nhận ra đường dẫn chặng không có trong danh mục", () => {
    expect(isUnknownRoutePath("/ve-may-bay/ha-noi-di-sao-hoa")).toBe(true);
    expect(isUnknownRoutePath("/ve-may-bay/ha-noi-di-da-nang")).toBe(false);
    expect(isUnknownRoutePath("/ve-may-bay/dat-cho")).toBe(false);
    expect(isUnknownRoutePath("/ve-may-bay/don/TVN123")).toBe(false);
    expect(isUnknownRoutePath("/ve-may-bay")).toBe(false);
  });
});
