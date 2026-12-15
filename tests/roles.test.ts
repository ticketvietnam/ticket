import { describe, expect, it } from "vitest";
import { can, toRole } from "@/lib/admin/roles";

describe("vai trò quản trị", () => {
  it("kế toán chỉ xem tiền, CSKH chỉ xử lý yêu cầu, không ai ngoài Chủ/Quản trị vận hành đơn", () => {
    const r = (role: string) => ({ role });
    expect(can(r("accountant"), "finance")).toBe(true);
    expect(can(r("accountant"), "ops")).toBe(false);
    expect(can(r("accountant"), "requests")).toBe(false);
    expect(can(r("support"), "requests")).toBe(true);
    expect(can(r("support"), "finance")).toBe(false);
    expect(can(r("support"), "system")).toBe(false);
    for (const cap of ["ops", "requests", "finance", "system"] as const) {
      expect(can(r("owner"), cap)).toBe(true);
      expect(can(r("admin"), cap)).toBe(true);
    }
    expect(can(null, "finance")).toBe(false);
  });
  it("giá trị lạ thành quyền thấp nhất", () => {
    expect(toRole("accountant")).toBe("accountant");
    expect(toRole("root")).toBe("support");
    expect(toRole(null)).toBe("support");
  });
});
