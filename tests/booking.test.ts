import { beforeEach, describe, expect, it, vi } from "vitest";
import { ageOn, checkPassengers, toTicketName, toTripotaPassengers, type PassengerInput } from "@/lib/booking/passengers";
import { TripotaClient, parseTripotaTime } from "@/lib/tripota/client";
import { _resetTripotaForTests, checkOffer, getOffer, holdOffer, searchFlights } from "@/lib/tripota";
import { mockSearch } from "@/lib/tripota/mock";
import { offerSecrets } from "@/lib/tripota/normalize";
import { searchInput } from "@/lib/tripota/types";

const adt = (o: Partial<PassengerInput> = {}): PassengerInput => ({ type: "ADT", gender: "M", surname: "NGUYEN", givenName: "VAN AN", ...o });

describe("tên trên vé", () => {
  it("bỏ dấu và viết hoa", () => {
    expect(toTicketName("  Nguyễn   Văn Đức ")).toBe("NGUYEN VAN DUC");
    expect(toTicketName("Trần Thị Ánh Tuyết")).toBe("TRAN THI ANH TUYET");
  });
});

describe("độ tuổi và số khách", () => {
  it("tính tuổi tròn tại ngày bay", () => {
    expect(ageOn("2015-03-10", "2027-03-09")).toBe(11);
    expect(ageOn("2015-03-10", "2027-03-10")).toBe(12);
  });
  it("bắt số khách không khớp", () => {
    expect(checkPassengers([adt()], { adt: 2, chd: 0, inf: 0 }, "2027-01-10", false)).toContain(
      "Số hành khách không khớp với lúc tìm chuyến.",
    );
  });
  it("em bé phải dưới 2 tuổi và có ngày sinh", () => {
    const errs = checkPassengers(
      [adt(), { ...adt(), type: "INF", dateOfBirth: "2024-01-01" }],
      { adt: 1, chd: 0, inf: 1 },
      "2027-01-10",
      false,
    );
    expect(errs.join(" ")).toContain("em bé dưới 2 tuổi");
  });
  it("chuyến quốc tế cần hộ chiếu còn hạn", () => {
    expect(checkPassengers([adt()], { adt: 1, chd: 0, inf: 0 }, "2027-01-10", true).join(" ")).toContain("hộ chiếu");
  });
  it("hợp lệ thì không có lỗi", () => {
    expect(
      checkPassengers(
        [adt(), { ...adt(), type: "CHD", dateOfBirth: "2020-01-01" }, { ...adt(), type: "INF", dateOfBirth: "2026-06-01" }],
        { adt: 1, chd: 1, inf: 1 },
        "2027-01-10",
        false,
      ),
    ).toEqual([]);
  });
});

describe("chuyển hành khách sang Tripota", () => {
  it("người lớn trước, em bé gắn với người lớn theo thứ tự", () => {
    const out = toTripotaPassengers([
      { ...adt(), type: "INF", gender: "F", dateOfBirth: "2026-06-01" },
      adt(),
      adt({ gender: "F", givenName: "THI B" }),
      { ...adt(), type: "INF", dateOfBirth: "2026-07-01" },
    ]);
    expect(out.map((p) => [p.index, p.type, p.title, p.parentId])).toEqual([
      [1, "ADT", "MR", undefined],
      [2, "ADT", "MS", undefined],
      [3, "INF", "MISS", 1],
      [4, "INF", "MSTR", 2],
    ]);
  });
});

describe("giữ chỗ", () => {
  it("book luôn gửi autoIssue=false, kể cả khi bị truyền true", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ accessToken: "t", expiresIn: 86400 })))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: true, bookingCode: "ABC123", totalAmount: 100, expirationDate: "09122026 1521" })),
      );
    const client = new TripotaClient({ baseUrl: "https://x.test", partnerCode: "p", userName: "u", password: "pw", fetch: fetchFn });
    const req = {
      system: "VJ",
      flightValues: ["fv"],
      contact: { name: "A", phone: "0900000000", email: "a@b.vn", receiveEmail: false },
      passengers: [],
      autoIssue: true,
    } as unknown as Parameters<TripotaClient["hold"]>[0];
    const r = await client.hold(req);
    expect(r.bookingCode).toBe("ABC123");
    const sent = JSON.parse(fetchFn.mock.calls[1][1]!.body as string);
    expect(sent.autoIssue).toBe(false);
  });

  it("đọc được cả hai dạng thời gian của Tripota (giờ Việt Nam)", () => {
    expect(parseTripotaTime("09122026 1521")?.toISOString()).toBe("2026-12-09T08:21:00.000Z");
    expect(parseTripotaTime("2026-12-09T15:21:00")?.toISOString()).toBe("2026-12-09T08:21:00.000Z");
    expect(parseTripotaTime("2026-12-09T08:21:00Z")?.toISOString()).toBe("2026-12-09T08:21:00.000Z");
    expect(parseTripotaTime("rác")).toBeNull();
  });
});

describe("lựa chọn giữ phía server", () => {
  const input = searchInput.parse({ from: "HAN", to: "SGN", departDate: "2027-01-10" });
  beforeEach(() => _resetTripotaForTests());

  it("lấy flightValue theo từng lựa chọn, hãng tính giá cho 1A", () => {
    const s = offerSecrets(mockSearch("1A", input));
    expect([...s.values()][0]).toMatchObject({ system: "1A", flightValues: ["mock"], validatingCarrier: "VN" });
  });

  it("tìm → kiểm giá → giữ chỗ với dữ liệu mẫu, id ngẫu nhiên và không lộ flightValue", async () => {
    vi.stubEnv("TRIPOTA_MODE", "mock");
    const res = await searchFlights(input);
    expect(JSON.stringify(res)).not.toContain("flightValue");
    const id = res.offers[0].id;
    expect(id).not.toContain(":");
    expect((await getOffer(id))?.flightValues).toEqual(["mock"]);
    const entry = await checkOffer(id);
    const hold = await holdOffer(entry, {
      contact: { name: "A", phone: "0900000000", email: "a@b.vn", receiveEmail: false },
      passengers: [],
    });
    expect(hold.bookingCode).toMatch(/^[A-Z0-9]{6}$/);
    expect(hold.expiresAt!.getTime()).toBeGreaterThan(Date.now());
    vi.unstubAllEnvs();
  });
});
