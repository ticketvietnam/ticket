import { describe, expect, it } from "vitest";
import { memoryOfferStore, OFFER_TTL_MS, type StoredOffer } from "@/lib/tripota/offer-store";

const entry = (at: number) => ({ at, system: "VJ", flightValues: ["x"], mode: "mock" }) as unknown as StoredOffer;

describe("kho lựa chọn trong bộ nhớ", () => {
  it("hết hạn sau 20 phút, patch giữ dữ liệu cũ", async () => {
    const s = memoryOfferStore();
    const now = Date.now();
    await s.saveMany([{ id: "a", entry: entry(now) }, { id: "b", entry: entry(now - OFFER_TTL_MS - 1) }]);
    expect(await s.get("b")).toBeNull();
    await s.patch("a", { checkedTotal: 100 });
    expect(await s.get("a")).toMatchObject({ checkedTotal: 100, flightValues: ["x"] });
    expect(await s.purge()).toBe(1);
  });
});
