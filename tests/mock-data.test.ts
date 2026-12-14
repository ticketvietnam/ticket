import { describe, expect, it } from "vitest";
import { issueBlocker } from "@/lib/booking/orders";
import { isDomesticRoute, mockHold, mockIssue, mockScenario, mockSearch } from "@/lib/tripota/mock";
import { normalizeSearch } from "@/lib/tripota/normalize";
import { searchInput } from "@/lib/tripota/types";

const gate = { flagOn: false, dailyLimit: 0, maxAmount: 0, issuedToday: 99 };

describe("dữ liệu mẫu vé máy bay", () => {
  const input = searchInput.parse({ from: "HAN", to: "SGN", departDate: "2027-03-10", adt: 2, chd: 1 });

  it("cùng chặng, cùng ngày ra cùng kết quả", () => {
    expect(mockSearch("VJ", input)).toEqual(mockSearch("VJ", input));
  });

  it("chặng trục có nhiều chuyến, nhiều hãng trên hệ 1A", () => {
    const offers = normalizeSearch(mockSearch("1A", input));
    expect(offers.length).toBeGreaterThanOrEqual(5);
    const carriers = new Set(offers.flatMap((o) => o.journeys.flatMap((j) => j.carriers)));
    expect(carriers.size).toBeGreaterThanOrEqual(2);
  });

  it("tổng tiền khớp số khách, giờ đến sau giờ đi", () => {
    for (const fd of mockSearch("VJ", input)[0].fareDatas!) {
      expect(fd.totalPrice).toBe(fd.priceAdt * 2 + fd.priceChd);
      for (const f of fd.options[0].flights) expect(f.endDate > f.startDate).toBe(true);
    }
  });

  it("khứ hồi có hai chiều; quốc tế trên 1A có chuyến nối", () => {
    const rt = searchInput.parse({ from: "SGN", to: "ICN", departDate: "2027-03-10", returnDate: "2027-03-17" });
    const offers = normalizeSearch(mockSearch("1A", rt));
    expect(offers.every((o) => o.journeys.length === 2)).toBe(true);
    expect(offers.some((o) => o.journeys[0].stops === 1)).toBe(true);
    expect(isDomesticRoute("SGN", "ICN")).toBe(false);
    expect(isDomesticRoute("HAN", "PQC")).toBe(true);
  });
});

describe("kịch bản lỗi mẫu", () => {
  it("chọn kịch bản theo email", () => {
    expect(mockScenario("an+xuatve-loi@vidu.vn")).toBe("xuatve-loi");
    expect(mockScenario("an@vidu.vn")).toBeNull();
  });

  it("giữ chỗ lỗi và hết hạn sớm", () => {
    expect(() => mockHold(1_000_000, new Date(), "giucho-loi")).toThrow(/hết chỗ/);
    const now = new Date("2027-01-01T00:00:00Z");
    // 40 phút sau, giờ VN (UTC+7), không múi giờ.
    expect(mockHold(1, now, "hethan-som").expirationDate).toBe("2027-01-01T07:40:00");
  });

  it("xuất vé lỗi chắc chắn và lỗi không rõ", () => {
    expect(() => mockIssue("xuatve-loi")).toThrow(expect.objectContaining({ name: "TripotaError", httpStatus: 200 }));
    expect(() => mockIssue("xuatve-chuaro")).toThrow(expect.objectContaining({ name: "TimeoutError" }));
    expect(mockIssue(null, [{ surname: "A" }, { surname: "B" }])).toHaveLength(2);
  });

  it("đơn mẫu xuất vé không cần công tắc, trừ đơn giữ nguyên trạng thái", () => {
    expect(issueBlocker({ totalAmount: 9e9, issueApprovedBy: null, mode: "mock", contactEmail: "a@b.vn" }, gate)).toBeNull();
    expect(issueBlocker({ totalAmount: 1, issueApprovedBy: null, mode: "mock", contactEmail: "x+giu-trangthai@example.com" }, gate)).toMatch(/giữ nguyên/);
    expect(issueBlocker({ totalAmount: 1, issueApprovedBy: null, mode: "live" }, gate)).toMatch(/tắt/);
  });
});
