import { describe, expect, it } from "vitest";
import { addDays, longDate, monthGrid, pickDate, shortDate, weekday } from "@/lib/flights/dates";
import { paxBounds, paxLabel, paxShort, stepPax } from "@/lib/flights/pax";

describe("ngày trên ô tìm chuyến", () => {
  it("thứ và cách hiển thị", () => {
    expect(weekday("2026-12-24")).toBe(4);
    expect(shortDate("2026-12-24")).toBe("T5, 24/12");
    expect(shortDate("2026-12-27")).toBe("CN, 27/12");
    expect(longDate("2027-01-01")).toBe("Thứ Sáu, 1 tháng 1 năm 2027");
  });
  it("cộng ngày qua tháng, qua năm", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
  it("lưới tháng bắt đầu thứ Hai", () => {
    const g = monthGrid(2026, 12);
    // 1/12/2026 là thứ Ba: ô đầu trống, ô thứ hai là ngày 1.
    expect(g[0][0]).toBeNull();
    expect(g[0][1]).toBe("2026-12-01");
    expect(g.flat().filter(Boolean)).toHaveLength(31);
    expect(g.every((w) => w.length === 7)).toBe(true);
  });
  it("chọn ngày đi rồi ngày về trên một lịch", () => {
    const s = { depart: "2026-12-20", ret: "", roundTrip: true, editing: "depart" as const };
    const a = pickDate(s, "2026-12-24");
    expect(a).toEqual({ depart: "2026-12-24", ret: "", next: "return" });
    const b = pickDate({ ...s, depart: a.depart, editing: "return" }, "2026-12-28");
    expect(b).toEqual({ depart: "2026-12-24", ret: "2026-12-28", next: null });
    // Chọn ngày về trước ngày đi: coi là ngày đi mới.
    expect(pickDate({ ...s, depart: "2026-12-24", editing: "return" }, "2026-12-22")).toEqual({
      depart: "2026-12-22",
      ret: "",
      next: "return",
    });
    // Đổi ngày đi mà ngày về vẫn sau đó: giữ ngày về.
    expect(pickDate({ depart: "2026-12-24", ret: "2026-12-28", roundTrip: true, editing: "depart" }, "2026-12-25").ret).toBe(
      "2026-12-28",
    );
    expect(pickDate({ ...s, roundTrip: false }, "2026-12-24")).toEqual({ depart: "2026-12-24", ret: "", next: null });
  });
});

describe("chọn hành khách", () => {
  it("tối đa 9 ghế, em bé không quá người lớn", () => {
    expect(paxBounds({ adt: 1, chd: 0, inf: 0 })).toEqual({
      adt: { min: 1, max: 9 },
      chd: { min: 0, max: 8 },
      inf: { min: 0, max: 1 },
    });
    expect(stepPax({ adt: 5, chd: 4, inf: 0 }, "adt", 1).adt).toBe(5);
    expect(stepPax({ adt: 2, chd: 0, inf: 2 }, "adt", -1).adt).toBe(2);
    expect(stepPax({ adt: 1, chd: 0, inf: 1 }, "inf", 1).inf).toBe(1);
    expect(stepPax({ adt: 1, chd: 0, inf: 0 }, "adt", -1).adt).toBe(1);
  });
  it("nhãn", () => {
    expect(paxLabel({ adt: 2, chd: 1, inf: 1 })).toBe("2 người lớn, 1 trẻ em, 1 em bé");
    expect(paxShort({ adt: 1, chd: 0, inf: 0 })).toBe("1 người lớn");
    expect(paxShort({ adt: 2, chd: 1, inf: 0 })).toBe("3 khách");
  });
});
