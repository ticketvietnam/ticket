import { describe, expect, it } from "vitest";
import { matchTicket, ticketRows } from "@/lib/admin/ticket-rows";

const base = {
  code: "TVN123",
  bookingCode: "ABC123",
  system: "VN",
  status: "ISSUED",
  issuedAt: new Date("2026-12-10T03:00:00Z"),
  totalAmount: 3_000_000,
  serviceFee: 150_000,
  itinerary: {
    journeys: [
      { from: "HAN", to: "SGN", carriers: ["VN"], flightNumbers: ["VN213"], departAt: "2027-01-05T07:00:00", fareClass: "E" },
      { from: "SGN", to: "HAN", carriers: ["VN"], flightNumbers: ["VN226"], departAt: "2027-01-09T19:00:00", fareClass: "E" },
    ],
  },
  passengers: [
    { type: "ADT", surname: "NGUYEN", givenName: "VAN AN" },
    { type: "INF", surname: "NGUYEN", givenName: "BE" },
  ],
  tickets: [
    { surname: "NGUYEN", givenName: "BE", ticketNumber: "7382100000002" },
    { surname: "NGUYEN", givenName: "VAN AN", ticketNumber: "7382100000001", passengerType: "ADT" },
  ],
};

describe("bảng vé xuất", () => {
  it("mỗi vé một dòng, ghép đúng hành khách và phí theo loại khách", () => {
    const rows = ticketRows([{ ...base, feeRule: { perPax: { adt: 100_000, chd: 80_000, inf: 50_000 } } }]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ ticketNumber: "7382100000002", name: "NGUYEN BE", paxType: "INF", serviceFee: 50_000 });
    expect(rows[1]).toMatchObject({ paxType: "ADT", serviceFee: 100_000, route: "HAN-SGN / SGN-HAN", flights: "VN213 / VN226" });
    expect(rows[1].departAt).toBe("2027-01-05 07:00 / 2027-01-09 19:00");
    expect(rows[0].ticketsInOrder).toBe(2);
  });

  it("đơn cũ không có bản chụp phí thì chia đều; đơn chưa có vé thì bỏ qua", () => {
    const rows = ticketRows([{ ...base, feeRule: null }, { ...base, code: "TVN124", tickets: [], feeRule: null }]);
    expect(rows.map((r) => r.serviceFee)).toEqual([75_000, 75_000]);
    expect(rows.every((r) => r.orderCode === "TVN123")).toBe(true);
  });

  it("tìm theo số vé, PNR, mã đơn, tên", () => {
    const [r] = ticketRows([{ ...base, feeRule: null }]);
    expect(matchTicket(r, null)).toBe(true);
    expect(matchTicket(r, "00002")).toBe(true);
    expect(matchTicket(r, "abc123")).toBe(true);
    expect(matchTicket(r, "tvn123")).toBe(true);
    expect(matchTicket(r, "nguyen be")).toBe(true);
    expect(matchTicket(r, "TRAN")).toBe(false);
  });
});
