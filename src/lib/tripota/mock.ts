import type { SearchInput, SearchResponse } from "./types";

/**
 * Dữ liệu mẫu cho máy lập trình viên và CI (không gọi Tripota).
 * Server thật luôn có TRIPOTA_* nên không dùng tới file này.
 */
export function mockSearch(system: string, input: SearchInput): SearchResponse {
  const carrier = system === "1A" ? "VN" : system;
  const legs = [{ leg: 1, from: input.from, to: input.to, date: input.departDate }];
  if (input.returnDate) legs.push({ leg: 2, from: input.to, to: input.from, date: input.returnDate });

  const fareDatas = [6, 9, 13, 18].map((hour, i) => {
    const priceAdt = 890_000 + i * 310_000 + (system === "1A" ? 450_000 : 0);
    return {
      fareDataId: i + 1,
      currency: "VND",
      adt: input.adt,
      chd: input.chd,
      inf: input.inf,
      priceAdt,
      priceChd: Math.round(priceAdt * 0.9),
      priceInf: 150_000,
      totalPrice: priceAdt * input.adt + Math.round(priceAdt * 0.9) * input.chd + 150_000 * input.inf,
      options: [
        {
          optionId: 1,
          flights: legs.map((l) => {
            const start = `${l.date}T${String(hour).padStart(2, "0")}:00:00`;
            const end = `${l.date}T${String(hour + 2).padStart(2, "0")}:10:00`;
            return {
              flightId: l.leg,
              leg: l.leg,
              startPoint: l.from,
              endPoint: l.to,
              startDate: start,
              endDate: end,
              duration: 130,
              stopNum: 0,
              noRefund: i === 0,
              flightValue: "mock",
              segments: [
                {
                  // Chuyến thứ 4 hết chỗ để thấy bộ lọc seatAvl hoạt động.
                  seatAvl: i === 3 ? 0 : 9 - i,
                  startPoint: l.from,
                  endPoint: l.to,
                  startDate: start,
                  endDate: end,
                  flightNumber: String(120 + i * 2 + l.leg),
                  marketingCarrier: carrier,
                  operatingCarrier: carrier,
                  fareClass: ["E", "Y", "M", "B"][i],
                  cabinCode: "Y",
                  handBaggage: "7kg",
                  freeBaggage: i === 0 ? "" : "20kg",
                  duration: 130,
                },
              ],
            };
          }),
        },
      ],
    };
  });
  return [{ system, status: true, error: null, fareDatas }];
}

// ---- Giữ chỗ mẫu ----

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function mockBookingCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += LETTERS[Math.floor(Math.random() * LETTERS.length)];
  return s;
}

/** Giữ chỗ mẫu: hạn giữ 3 giờ, định dạng ISO không múi giờ như Tripota trả thật. */
export function mockHold(totalAmount: number, now = new Date()) {
  const expires = new Date(now.getTime() + 3 * 3_600_000 + 7 * 3_600_000).toISOString().slice(0, 19);
  return { status: true, bookingCode: mockBookingCode(), totalAmount, expirationDate: expires, timePurchase: expires };
}
