import { afterEach, describe, expect, it } from "vitest";
import { feeFor, isDomesticOffer, parseRuleForm, pickRule, withFee, type FeeRule } from "@/lib/pricing/fees";
import { setFeeRulesForTests } from "@/lib/pricing/rules";
import { _resetTripotaForTests, getOffer, saleOffer, saleTotal, searchFlights } from "@/lib/tripota";
import { searchInput } from "@/lib/tripota/types";

const rule = (over: Partial<FeeRule>): FeeRule => ({
  id: over.id ?? "r",
  name: over.name ?? "r",
  active: true,
  airline: null,
  scope: "ALL",
  adt: 50_000,
  chd: 40_000,
  inf: 0,
  validFrom: null,
  validTo: null,
  priority: 0,
  ...over,
});

const now = new Date("2026-12-15T03:00:00Z");
const journey = (from: string, to: string, carrier = "VJ") => ({ from, to, carriers: [carrier] });

describe("chọn chính sách phí", () => {
  const rules = [
    rule({ id: "all", adt: 30_000 }),
    rule({ id: "dom", scope: "DOMESTIC", adt: 50_000 }),
    rule({ id: "vj", airline: "VJ", adt: 70_000 }),
    rule({ id: "vj-dom", airline: "VJ", scope: "DOMESTIC", adt: 90_000 }),
    rule({ id: "off", airline: "VN", scope: "DOMESTIC", adt: 1, active: false }),
  ];
  it("hãng cụ thể và phạm vi cụ thể thắng", () => {
    expect(pickRule(rules, "VJ", true, now)?.id).toBe("vj-dom");
    expect(pickRule(rules, "VJ", false, now)?.id).toBe("vj");
    expect(pickRule(rules, "VN", true, now)?.id).toBe("dom");
    expect(pickRule(rules, "VN", false, now)?.id).toBe("all");
  });
  it("bỏ chính sách tắt, chưa tới hạn, đã hết hạn", () => {
    const r = [
      rule({ id: "future", validFrom: new Date("2027-01-01T00:00:00+07:00"), priority: 9 }),
      rule({ id: "past", validTo: new Date("2026-12-01T00:00:00+07:00"), priority: 9 }),
      rule({ id: "ok", priority: 1 }),
    ];
    expect(pickRule(r, "VJ", true, now)?.id).toBe("ok");
    expect(pickRule([], "VJ", true, now)).toBeNull();
  });
  it("cùng độ cụ thể thì ưu tiên lớn hơn thắng", () => {
    expect(pickRule([rule({ id: "a", priority: 1 }), rule({ id: "b", priority: 5 })], "VJ", true, now)?.id).toBe("b");
  });
});

describe("tính phí", () => {
  const rules = [rule({ adt: 50_000, chd: 40_000, inf: 10_000 })];
  it("mỗi khách mỗi chiều, khứ hồi nhân đôi", () => {
    const one = feeFor(rules, { journeys: [journey("HAN", "SGN")] } as never, { adt: 2, chd: 1, inf: 1 }, now);
    expect(one.total).toBe(2 * 50_000 + 40_000 + 10_000);
    const rt = feeFor(rules, { journeys: [journey("HAN", "SGN"), journey("SGN", "HAN")] } as never, { adt: 1, chd: 0, inf: 0 }, now);
    expect(rt.perPax.adt).toBe(100_000);
    expect(rt.total).toBe(100_000);
  });
  it("nội địa chỉ khi mọi điểm ở Việt Nam", () => {
    expect(isDomesticOffer({ journeys: [journey("HAN", "SGN")] } as never)).toBe(true);
    expect(isDomesticOffer({ journeys: [journey("HAN", "BKK")] } as never)).toBe(false);
  });
  it("giá bán = giá nhập + phí", () => {
    const fee = feeFor(rules, { journeys: [journey("HAN", "SGN")] } as never, { adt: 1, chd: 0, inf: 0 }, now);
    expect(withFee({ priceAdt: 1_000_000, totalPrice: 1_000_000 }, fee)).toEqual({ priceAdt: 1_050_000, totalPrice: 1_050_000 });
  });
});

describe("form chính sách", () => {
  const form = (v: Record<string, string>) => (k: string) => v[k] ?? null;
  it("chuẩn hoá mã hãng, ngày theo giờ Việt Nam, số có dấu chấm", () => {
    const r = parseRuleForm(form({ name: "VJ nội địa", airline: "vj", scope: "DOMESTIC", adt: "50.000", chd: "40000", inf: "", validTo: "2026-12-31" }));
    expect("value" in r && r.value).toMatchObject({ airline: "VJ", adt: 50_000, chd: 40_000, inf: 0, validFrom: null });
    expect("value" in r && r.value.validTo?.toISOString()).toBe("2026-12-31T16:59:59.999Z");
  });
  it("từ chối mức phí âm, quá lớn, ngày ngược", () => {
    expect(parseRuleForm(form({ name: "x1", adt: "-1", chd: "0" }))).toHaveProperty("error");
    expect(parseRuleForm(form({ name: "x1", adt: "50000000", chd: "0" }))).toHaveProperty("error");
    expect(parseRuleForm(form({ name: "x1", adt: "1", chd: "0", validFrom: "2027-01-02", validTo: "2027-01-01" }))).toHaveProperty("error");
    expect(parseRuleForm(form({ name: "x1", adt: "1", chd: "0", airline: "VJA" }))).toHaveProperty("error");
  });
});

describe("tìm chuyến cộng phí dịch vụ", () => {
  afterEach(() => {
    setFeeRulesForTests(null);
    _resetTripotaForTests();
  });
  it("khách thấy giá bán, lựa chọn lưu giá nhập và phí", async () => {
    _resetTripotaForTests();
    const input = searchInput.parse({ from: "HAN", to: "SGN", departDate: "2027-02-10", adt: 2 });
    const base = (await searchFlights(input)).offers;
    _resetTripotaForTests();
    setFeeRulesForTests([rule({ adt: 60_000 })]);
    const sold = (await searchFlights(input)).offers;
    expect(sold.map((o) => o.totalPrice)).toEqual(base.map((o) => o.totalPrice + 120_000));
    expect(sold[0].priceAdt).toBe(base[0].priceAdt + 60_000);
    const entry = (await getOffer(sold[0].id))!;
    expect(entry.offer.totalPrice).toBe(base[0].totalPrice);
    expect(entry.fee?.total).toBe(120_000);
    expect(saleTotal(entry)).toBe(sold[0].totalPrice);
    expect(saleOffer(entry).priceAdt).toBe(sold[0].priceAdt);
  });
});
