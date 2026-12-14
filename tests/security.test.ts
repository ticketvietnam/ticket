import { describe, expect, it } from "vitest";
import { securityHeaders } from "@/lib/site/security";

describe("header bảo mật", () => {
  it("trang đơn không gửi Referer, không lưu cache", () => {
    const h = securityHeaders("/ve-may-bay/don/TVNABC123", true);
    expect(h["Referrer-Policy"]).toBe("no-referrer");
    expect(h["Cache-Control"]).toBe("no-store");
    expect(h["Strict-Transport-Security"]).toContain("max-age");
  });
  it("trang thường: chống nhúng khung, không HSTS khi chạy http", () => {
    const h = securityHeaders("/ve-may-bay", false);
    expect(h["X-Frame-Options"]).toBe("DENY");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["Strict-Transport-Security"]).toBeUndefined();
    expect(h["Cache-Control"]).toBeUndefined();
  });
});
