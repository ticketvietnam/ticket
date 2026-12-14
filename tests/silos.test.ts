import { describe, expect, it } from "vitest";
import { otherSilos, SILOS } from "@/lib/silos";

describe("dải liên kết cuối trang", () => {
  it("mỗi phân hệ chỉ liên kết sang hai phân hệ còn lại", () => {
    for (const s of SILOS) {
      const others = otherSilos(s.slug).map((o) => o.slug);
      expect(others).toHaveLength(2);
      expect(others).not.toContain(s.slug);
    }
  });
});
