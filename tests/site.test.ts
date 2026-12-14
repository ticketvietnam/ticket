import { describe, expect, it } from "vitest";
import { isPrivatePath, robotsHeader, siteIndexable } from "@/lib/site/indexing";
import { missingBusinessFields, safeMoitUrl, toBusinessInfo } from "@/lib/site/business";

describe("noindex", () => {
  it("mặc định không cho lập chỉ mục", () => {
    expect(siteIndexable({})).toBe(false);
    expect(robotsHeader("/ve-may-bay", {})).toContain("noindex");
  });
  it("tên miền chính chỉ chặn trang riêng tư", () => {
    const env = { SITE_INDEXABLE: "true" };
    expect(robotsHeader("/ve-may-bay", env)).toBeNull();
    expect(robotsHeader("/quan-tri/don-hang", env)).toContain("noindex");
    expect(robotsHeader("/ve-may-bay/don/TVNABC", env)).toContain("noindex");
    expect(isPrivatePath("/quan-trix")).toBe(false);
  });
});

describe("thông tin doanh nghiệp", () => {
  it("đọc từ cài đặt, thiếu thì báo", () => {
    const info = toBusinessInfo([
      { key: "business.legalName", value: " Công ty A " },
      { key: "business.email", value: "hotro@vidu.vn" },
    ]);
    expect(info.legalName).toBe("Công ty A");
    expect(info.phone).toBe("");
    expect(missingBusinessFields(info)).toHaveLength(3);
  });
  it("chỉ nhận link Bộ Công Thương", () => {
    expect(safeMoitUrl("https://online.gov.vn/Home/WebDetails/123")).toContain("online.gov.vn");
    expect(safeMoitUrl("https://evil.example/online.gov.vn")).toBeNull();
    expect(safeMoitUrl("javascript:alert(1)")).toBeNull();
  });
});
