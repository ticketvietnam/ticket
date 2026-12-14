import { describe, expect, it } from "vitest";
import { rangeStart, rate, vnDay } from "@/lib/ops/stats";

describe("số liệu: ngày theo giờ Việt Nam", () => {
  it("23:30 UTC là ngày hôm sau ở Việt Nam", () => {
    expect(vnDay(new Date("2026-12-14T23:30:00Z"))).toBe("2026-12-15");
    expect(vnDay(new Date("2026-12-14T16:59:00Z"))).toBe("2026-12-14");
  });
  it("kỳ 7 ngày bắt đầu 00:00 giờ VN của 6 ngày trước", () => {
    expect(rangeStart(7, new Date("2026-12-15T03:00:00Z")).toISOString()).toBe("2026-12-08T17:00:00.000Z");
    expect(rangeStart(1, new Date("2026-12-15T03:00:00Z")).toISOString()).toBe("2026-12-14T17:00:00.000Z");
  });
  it("tỷ lệ", () => {
    expect(rate(1, 4)).toBe("25%");
    expect(rate(1, 3)).toBe("33,3%");
    expect(rate(1, 0)).toBe("–");
  });
});
