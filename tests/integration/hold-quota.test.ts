import { describe, expect, it } from "vitest";
import { cancelHold, holdQuotaBlocker } from "@/lib/booking/orders";
import { heldOrder } from "./helpers";

describe("chống giữ chỗ ảo", () => {
  it("tối đa 2 chỗ giữ cùng lúc mỗi email/điện thoại, hủy bớt thì giữ tiếp được", async () => {
    expect(await holdQuotaBlocker("khach@vidu.vn", "0912345678")).toBeNull();
    const a = await heldOrder("khach@vidu.vn");
    await heldOrder("khach@vidu.vn");
    expect(await holdQuotaBlocker("KHACH@vidu.vn", "0999999999")).toMatch(/2 chỗ giữ/);
    expect(await holdQuotaBlocker("khac@vidu.vn", "0912345678")).toMatch(/2 chỗ giữ/);
    await cancelHold(a.id, "CANCELLED");
    expect(await holdQuotaBlocker("khach@vidu.vn", "0912345678")).toBeNull();
  });

  it("tối đa 6 lần giữ chỗ trong 24 giờ", async () => {
    for (let i = 0; i < 6; i++) {
      const o = await heldOrder("nhieu@vidu.vn");
      await cancelHold(o.id, "CANCELLED");
    }
    expect(await holdQuotaBlocker("nhieu@vidu.vn", "0900000001")).toMatch(/24 giờ/);
  });
});
