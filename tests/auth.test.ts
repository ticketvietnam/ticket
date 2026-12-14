import { describe, expect, it } from "vitest";
import { createRateLimiter } from "@/lib/rate-limit";
import { DUMMY_HASH, hashPassword, newSessionToken, sessionId, verifyPassword } from "@/lib/password";

describe("mật khẩu", () => {
  it("băm và kiểm tra đúng", async () => {
    const h = await hashPassword("mat-khau-rat-dai-123");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("mat-khau-rat-dai-123", h)).toBe(true);
    expect(await verifyPassword("sai-mat-khau", h)).toBe(false);
  });
  it("băm giả luôn sai", async () => {
    expect(await verifyPassword("bat-ky", DUMMY_HASH)).toBe(false);
  });
  it("DB chỉ giữ SHA-256 của token", () => {
    const { token, id } = newSessionToken();
    expect(id).toBe(sessionId(token));
    expect(id).not.toContain(token);
  });
});

describe("giới hạn tần suất", () => {
  it("chặn khi vượt ngưỡng và mở lại sau cửa sổ", () => {
    const allow = createRateLimiter(2, 1000);
    expect(allow("ip", 0)).toBe(true);
    expect(allow("ip", 10)).toBe(true);
    expect(allow("ip", 20)).toBe(false);
    expect(allow("other", 20)).toBe(true);
    expect(allow("ip", 1500)).toBe(true);
  });
});
