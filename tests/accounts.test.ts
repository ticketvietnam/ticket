import { describe, expect, it } from "vitest";
import { checkNewPassword, tempPassword } from "@/lib/admin/accounts";
import { AUDIT_LABEL } from "@/lib/ops/audit";

describe("mật khẩu quản trị", () => {
  it("mật khẩu tạm đủ dài và ngẫu nhiên", () => {
    const a = tempPassword();
    expect(a.length).toBe(16);
    expect(a).not.toBe(tempPassword());
    expect(checkNewPassword(a)).toBeNull();
  });
  it("chặn mật khẩu yếu", () => {
    expect(checkNewPassword("ngan")).toMatch(/ít nhất/);
    expect(checkNewPassword("aaaaaaaaaaaaaaa")).toMatch(/đơn giản/);
    expect(checkNewPassword("hong.pham-2026!", "hong@x.vn")).toMatch(/tên email/);
    expect(checkNewPassword("Ve-May-Bay-2026!", "hong@x.vn")).toBeNull();
  });
  it("mọi mã thao tác đều có nhãn tiếng Việt", () => {
    for (const v of Object.values(AUDIT_LABEL)) expect(v.length).toBeGreaterThan(2);
  });
});
