import type { FlightOffer, SearchResponse } from "./types";

/**
 * Chuyển phản hồi search của Tripota thành danh sách lựa chọn để hiển thị.
 * - Bỏ mọi lựa chọn có chặng hết chỗ (seatAvl = 0), vì không đặt được.
 * - Không đưa flightValue ra ngoài: chuỗi này chỉ dùng phía server cho select/book.
 * - Sắp xếp theo giá một người lớn tăng dần.
 */
export function normalizeSearch(response: SearchResponse): FlightOffer[] {
  const offers: FlightOffer[] = [];
  for (const block of response) {
    if (block.status === false) continue;
    const system = block.system ?? "?";
    for (const fare of block.fareDatas ?? []) {
      for (const option of fare.options) {
        const soldOut = option.flights.some((f) => f.segments.some((s) => s.seatAvl <= 0));
        if (soldOut || option.flights.length === 0) continue;
        offers.push({
          id: `${system}:${fare.fareDataId}:${option.optionId}`,
          system,
          currency: fare.currency,
          priceAdt: fare.priceAdt,
          totalPrice: fare.totalPrice,
          journeys: option.flights.map((f) => ({
            leg: f.leg,
            from: f.startPoint,
            to: f.endPoint,
            departAt: f.startDate,
            arriveAt: f.endDate,
            durationMin: f.duration ?? null,
            stops: f.stopNum ?? Math.max(0, f.segments.length - 1),
            noRefund: f.noRefund ?? false,
            carriers: [...new Set(f.segments.map((s) => s.marketingCarrier))],
            flightNumbers: f.segments.map((s) => `${s.marketingCarrier}${s.flightNumber}`),
            fareClass: f.segments[0]?.fareClass ?? null,
            handBaggage: f.segments[0]?.handBaggage || null,
            freeBaggage: f.segments[0]?.freeBaggage || null,
            minSeatAvl: Math.min(...f.segments.map((s) => s.seatAvl)),
          })),
        });
      }
    }
  }
  return offers.sort((a, b) => a.priceAdt - b.priceAdt);
}

export type OfferSecret = { system: string; flightValues: string[]; validatingCarrier: string | null };

/**
 * flightValue của từng lựa chọn, khóa giống id của normalizeSearch.
 * Chỉ giữ phía server để gọi select/book; không bao giờ gửi cho trình duyệt.
 */
export function offerSecrets(response: SearchResponse): Map<string, OfferSecret> {
  const out = new Map<string, OfferSecret>();
  for (const block of response) {
    if (block.status === false) continue;
    const system = block.system ?? "?";
    for (const fare of block.fareDatas ?? []) {
      for (const option of fare.options) {
        out.set(`${system}:${fare.fareDataId}:${option.optionId}`, {
          system,
          flightValues: option.flights.map((f) => f.flightValue),
          // GDS (1A, 1B, 1G) cần hãng tính giá; lấy hãng bán của chặng đầu.
          validatingCarrier: /^1[ABG]$/.test(system)
            ? (option.flights[0]?.segments[0]?.marketingCarrier ?? null)
            : null,
        });
      }
    }
  }
  return out;
}
