import { describe, expect, it } from "vitest";
import { summarizeOrders, summarizeSearches } from "@/lib/ops/angles";
import { lastDays, parseRange, rangeStart, rate, vnDay } from "@/lib/ops/stats";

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

describe("số liệu: khoảng ngày", () => {
  const now = new Date("2026-12-15T03:00:00Z");
  it("mặc định 30 ngày; ?d= chọn mốc có sẵn", () => {
    expect(parseRange({}, now)).toMatchObject({ from: "2026-11-16", to: "2026-12-15", days: 30, preset: 30 });
    expect(parseRange({ d: "7" }, now)).toMatchObject({ from: "2026-12-09", days: 7, preset: 7 });
    expect(lastDays(7, now).since.toISOString()).toBe(rangeStart(7, now).toISOString());
  });
  it("?tu=&den= chọn tay, gồm cả hai đầu; sai hoặc quá 366 ngày thì về mặc định", () => {
    const r = parseRange({ tu: "2026-12-01", den: "2026-12-12" }, now);
    expect(r).toMatchObject({ days: 12, preset: null });
    expect(r.since.toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(r.until.toISOString()).toBe("2026-12-12T17:00:00.000Z");
    expect(parseRange({ tu: "2026-12-01" }, now)).toMatchObject({ to: "2026-12-15", days: 15 });
    expect(parseRange({ tu: "2026-12-12", den: "2026-12-01" }, now).preset).toBe(30);
    expect(parseRange({ tu: "2024-01-01", den: "2026-12-01" }, now).preset).toBe(30);
    expect(parseRange({ tu: "xyz" }, now).preset).toBe(30);
  });
});

describe("số liệu ba góc", () => {
  it("góc tìm kiếm: khứ hồi, nội địa, tuyến và sân bay", () => {
    const s = summarizeSearches([
      { route: "HAN-SGN", count: 5, found: 4, roundTrip: 2, pax: 7 },
      { route: "SGN-BKK", count: 2, found: 2, roundTrip: 1, pax: 2 },
    ]);
    expect(s).toMatchObject({ total: 7, found: 6, roundTrip: 3, domestic: 5, pax: 9 });
    expect(s.routes[0]).toEqual({ key: "HAN-SGN", count: 5 });
    expect(s.airports[0]).toEqual({ key: "SGN", count: 7 });
  });

  it("góc đơn: loại hành trình, phạm vi, hãng, lãi gộp", () => {
    const j = (from: string, to: string, c = "VJ") => ({ from, to, carriers: [c] });
    const o = summarizeOrders(
      [
        { status: "ISSUED", totalAmount: 2_100_000, netAmount: 2_000_000, serviceFee: 100_000, itinerary: { journeys: [j("HAN", "SGN"), j("SGN", "HAN")] }, passengers: [{ type: "ADT" }, { type: "CHD" }], tickets: [{ passengerType: "ADT" }, { passengerType: "CHD" }] },
        { status: "HELD", totalAmount: 1_000_000, netAmount: null, serviceFee: 0, itinerary: { journeys: [j("SGN", "ICN", "VN")] }, passengers: [{ type: "ADT" }], tickets: null },
      ],
      "passengers",
    );
    expect(o).toMatchObject({ orders: 2, tickets: 3, sale: 3_100_000, net: 3_000_000, fee: 100_000 });
    expect(o.tripTypes.map((r) => r.key).sort()).toEqual(["oneway", "roundtrip"]);
    expect(o.scopes.find((r) => r.key === "domestic")).toMatchObject({ orders: 1, tickets: 2, fee: 100_000 });
    expect(o.airlines.find((r) => r.key === "VN")).toMatchObject({ orders: 1, sale: 1_000_000 });
    expect(o.paxTypes).toEqual([{ key: "ADT", count: 2 }, { key: "CHD", count: 1 }]);
    const issued = summarizeOrders([{ status: "ISSUED", totalAmount: 1, netAmount: 1, serviceFee: 0, itinerary: { journeys: [] }, passengers: [{}, {}], tickets: [{}] }], "tickets");
    expect(issued.tickets).toBe(1);
  });
});
