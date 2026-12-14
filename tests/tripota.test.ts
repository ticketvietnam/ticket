import { describe, expect, it, vi } from "vitest";
import { assertDateWindow, TripotaClient, TripotaError } from "@/lib/tripota/client";
import { mockSearch } from "@/lib/tripota/mock";
import { normalizeSearch } from "@/lib/tripota/normalize";
import { searchInput } from "@/lib/tripota/types";

const input = searchInput.parse({ from: "han", to: "SGN", departDate: "2027-01-10" });

describe("chuẩn hoá kết quả tìm chuyến", () => {
  const offers = normalizeSearch(mockSearch("VJ", input));

  it("bỏ lựa chọn hết chỗ", () => {
    const raw = mockSearch("VJ", input)[0].fareDatas!;
    const soldOut = raw.filter((f) => f.options[0].flights.some((fl) => fl.segments.some((sg) => sg.seatAvl <= 0))).length;
    expect(offers).toHaveLength(raw.length - soldOut);
    expect(offers.every((o) => o.journeys.every((j) => j.minSeatAvl > 0))).toBe(true);
  });

  it("sắp theo giá người lớn tăng dần", () => {
    const prices = offers.map((o) => o.priceAdt);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it("không bao giờ đưa flightValue ra ngoài", () => {
    expect(JSON.stringify(offers)).not.toContain("flightValue");
  });

  it("bỏ khối status=false", () => {
    expect(normalizeSearch([{ system: "1A", status: false, error: { id: "X", message: "lỗi" } }])).toEqual([]);
  });
});

describe("kiểm tra yêu cầu", () => {
  it("chuẩn hoá mã sân bay thành chữ hoa", () => {
    expect(input.from).toBe("HAN");
  });
  it("từ chối điểm đi trùng điểm đến", () => {
    expect(searchInput.safeParse({ from: "HAN", to: "han", departDate: "2027-01-10" }).success).toBe(false);
  });
  it("từ chối em bé nhiều hơn người lớn", () => {
    expect(searchInput.safeParse({ ...input, adt: 1, inf: 2 }).success).toBe(false);
  });
});

describe("cửa sổ ngày bay", () => {
  const now = new Date("2026-12-14T20:00:00Z"); // 03:00 ngày 15/12 giờ Việt Nam
  it("tính hôm nay theo giờ Việt Nam", () => {
    expect(() => assertDateWindow("2026-12-14", now)).toThrow("Ngày bay đã qua");
    expect(() => assertDateWindow("2026-12-15", now)).not.toThrow();
  });
  it("không quá 365 ngày", () => {
    expect(() => assertDateWindow("2027-12-15", now)).not.toThrow();
    expect(() => assertDateWindow("2027-12-16", now)).toThrow(TripotaError);
  });
});

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function makeClient(fetchFn: typeof fetch, log = vi.fn()) {
  return new TripotaClient({
    baseUrl: "https://tripota.test",
    partnerCode: "P",
    userName: "u",
    password: "secret-pw",
    fetch: fetchFn,
    log,
  });
}

const signIn = () => json(200, { accessToken: "tok-1", expiresIn: 86400 });

describe("client Tripota", () => {
  it("đăng nhập rồi tìm, gửi Bearer token, không ghi token vào nhật ký", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(signIn())
      .mockResolvedValueOnce(json(200, mockSearch("VJ", input)));
    const log = vi.fn();
    const res = await makeClient(fetchFn, log).search("VJ", input);
    expect(res[0].fareDatas).toEqual(mockSearch("VJ", input)[0].fareDatas);
    const [, init] = fetchFn.mock.calls[1];
    expect((init!.headers as Record<string, string>).authorization).toBe("Bearer tok-1");
    expect(JSON.parse(init!.body as string)).toMatchObject({ system: "VJ", flights: [{ leg: 1, startPoint: "HAN" }] });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/tok-1|secret-pw/);
  });

  it("gặp 401 thì đăng nhập lại và thử một lần", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(signIn())
      .mockResolvedValueOnce(json(401, {}))
      .mockResolvedValueOnce(json(200, { accessToken: "tok-2", expiresIn: 86400 }))
      .mockResolvedValueOnce(json(200, mockSearch("VJ", input)));
    await makeClient(fetchFn).search("VJ", input);
    expect(fetchFn).toHaveBeenCalledTimes(4);
  });

  it("đọc lỗi dạng HTTP 4xx", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(signIn())
      .mockResolvedValueOnce(json(400, { errors: [{ errorCode: { id: "E01", message: "Sai hành trình" } }] }));
    await expect(makeClient(fetchFn).search("VJ", input)).rejects.toMatchObject({
      code: "E01",
      message: "Sai hành trình",
      httpStatus: 400,
    });
  });

  it("đọc lỗi dạng HTTP 200 status=false", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(signIn())
      .mockResolvedValueOnce(json(200, [{ system: "VJ", status: false, error: { id: "NF", message: "Không có chuyến" } }]));
    await expect(makeClient(fetchFn).search("VJ", input)).rejects.toMatchObject({ code: "NF" });
  });
});

describe("ghi lỗi mạng", () => {
  it("ghi kèm mã nguyên nhân vào nhật ký", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockRejectedValue(
      Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } }),
    );
    const log = vi.fn();
    await expect(makeClient(fetchFn, log).search("VJ", input)).rejects.toThrow("fetch failed");
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ ok: false, error: "fetch failed (ECONNRESET)" }));
  });
});
