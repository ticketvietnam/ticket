import { describe, expect, it } from "vitest";
import { airportLabel, fold, searchAirports } from "@/lib/flights/airports";
import { fromSearchParams, pushRecent, searchKey, toQueryString, validRecent } from "@/lib/flights/query";

describe("gợi ý sân bay", () => {
  it("bỏ dấu, đ thành d", () => {
    expect(fold("Đà Nẵng")).toBe("da nang");
    expect(fold("  TP. Hồ   Chí Minh ")).toBe("tp ho chi minh");
  });
  it("tìm theo tên không dấu, tên cũ, mã", () => {
    expect(searchAirports("da nang")[0].code).toBe("DAD");
    expect(searchAirports("sai gon")[0].code).toBe("SGN");
    expect(searchAirports("hcm")[0].code).toBe("SGN");
    expect(searchAirports("pqc")[0].code).toBe("PQC");
    expect(searchAirports("ha long")[0].code).toBe("VDO");
    expect(searchAirports("tokyo").map((a) => a.code)).toEqual(expect.arrayContaining(["NRT", "HND"]));
    expect(searchAirports("zzzz")).toEqual([]);
  });
  it("ưu tiên sân bay trong nước khi trùng mức khớp", () => {
    expect(searchAirports("ha")[0].country).toBe("VN");
  });
  it("nhãn hiển thị", () => {
    expect(airportLabel("han")).toBe("Hà Nội (HAN)");
    expect(airportLabel("XYZ")).toBe("XYZ");
  });
});

describe("điều kiện tìm trên URL", () => {
  const q = { from: "HAN", to: "SGN", departDate: "2026-12-20", returnDate: "2026-12-25", adt: 2, chd: 1, inf: 0 };
  it("đi và về giữ nguyên", () => {
    const s = toQueryString({ ...q, sort: "duration" });
    expect(s).toBe("tu=HAN&den=SGN&di=2026-12-20&ve=2026-12-25&nl=2&te=1&sx=duration");
    expect(fromSearchParams(new URLSearchParams(s))).toEqual({ ...q, sort: "duration" });
  });
  it("URL sai hoặc thiếu thì null", () => {
    expect(fromSearchParams(new URLSearchParams("tu=HAN&den=HAN&di=2026-12-20"))).toBeNull();
    expect(fromSearchParams(new URLSearchParams("tu=HAN&den=SGN"))).toBeNull();
    expect(fromSearchParams(new URLSearchParams("tu=HAN&den=SGN&di=20-12-2026"))).toBeNull();
    expect(fromSearchParams(new URLSearchParams("tu=HAN&den=SGN&di=2026-12-20&nl=1&eb=2"))).toBeNull();
  });
  it("chữ thường, sắp xếp lạ được chuẩn hóa", () => {
    expect(fromSearchParams(new URLSearchParams("tu=han&den=sgn&di=2026-12-20&sx=abc"))).toMatchObject({ from: "HAN", to: "SGN", adt: 1, sort: "price" });
  });
  it("tìm gần đây: bỏ trùng, tối đa 5, bỏ chuyến đã qua", () => {
    let list: string[] = [];
    for (let d = 20; d <= 26; d++) list = pushRecent(list, { ...q, departDate: `2026-12-${d}`, returnDate: undefined });
    list = pushRecent(list, { ...q, departDate: "2026-12-24", returnDate: undefined });
    expect(list).toHaveLength(5);
    expect(list[0]).toBe(searchKey({ ...q, departDate: "2026-12-24", returnDate: undefined }));
    expect(new Set(list).size).toBe(5);
    expect(validRecent([...list, "rác", 5], "2026-12-25").map((r) => r.departDate)).toEqual(["2026-12-26", "2026-12-25"]);
    expect(validRecent("không phải mảng", "")).toEqual([]);
  });
});
