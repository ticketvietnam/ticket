import { TripotaError } from "./client";
import type { SearchInput, SearchResponse } from "./types";

/**
 * Dữ liệu mẫu (không gọi Tripota). Dùng khi chưa có TRIPOTA_* hoặc TRIPOTA_MODE=mock,
 * để dev, UX và UI làm đủ luồng trong lúc chờ whitelist IP.
 *
 * Kết quả cố định theo (hệ, chặng, ngày): tìm lại cùng chặng cùng ngày ra cùng danh sách.
 * Có đủ các trường hợp cần thiết kế: nhiều hãng, giá rẻ không hoàn, chuyến nối chặng (quốc tế),
 * chuyến hết chỗ (bị lọc), ít chỗ, giá đổi khi kiểm tra lại (flightValue "mock:doi-gia").
 */

// ---- Sân bay ----

type Airport = { city: string; country: string; lat: number; lon: number };

export const MOCK_AIRPORTS: Record<string, Airport> = {
  HAN: { city: "Hà Nội", country: "VN", lat: 21.22, lon: 105.81 },
  SGN: { city: "TP. Hồ Chí Minh", country: "VN", lat: 10.82, lon: 106.66 },
  DAD: { city: "Đà Nẵng", country: "VN", lat: 16.04, lon: 108.2 },
  CXR: { city: "Nha Trang", country: "VN", lat: 11.99, lon: 109.22 },
  PQC: { city: "Phú Quốc", country: "VN", lat: 10.17, lon: 103.99 },
  HPH: { city: "Hải Phòng", country: "VN", lat: 20.82, lon: 106.72 },
  VII: { city: "Vinh", country: "VN", lat: 18.74, lon: 105.67 },
  HUI: { city: "Huế", country: "VN", lat: 16.4, lon: 107.7 },
  VCA: { city: "Cần Thơ", country: "VN", lat: 10.09, lon: 105.71 },
  DLI: { city: "Đà Lạt", country: "VN", lat: 11.75, lon: 108.37 },
  BMV: { city: "Buôn Ma Thuột", country: "VN", lat: 12.67, lon: 108.12 },
  UIH: { city: "Quy Nhơn", country: "VN", lat: 13.95, lon: 109.04 },
  THD: { city: "Thanh Hóa", country: "VN", lat: 19.9, lon: 105.47 },
  VDO: { city: "Vân Đồn", country: "VN", lat: 21.12, lon: 107.41 },
  VCS: { city: "Côn Đảo", country: "VN", lat: 8.73, lon: 106.63 },
  BKK: { city: "Bangkok", country: "TH", lat: 13.69, lon: 100.75 },
  SIN: { city: "Singapore", country: "SG", lat: 1.36, lon: 103.99 },
  KUL: { city: "Kuala Lumpur", country: "MY", lat: 2.74, lon: 101.7 },
  ICN: { city: "Seoul", country: "KR", lat: 37.46, lon: 126.44 },
  NRT: { city: "Tokyo", country: "JP", lat: 35.77, lon: 140.39 },
  TPE: { city: "Đài Bắc", country: "TW", lat: 25.08, lon: 121.23 },
  HKG: { city: "Hồng Kông", country: "HK", lat: 22.31, lon: 113.92 },
  PNH: { city: "Phnôm Pênh", country: "KH", lat: 11.55, lon: 104.84 },
  SYD: { city: "Sydney", country: "AU", lat: -33.94, lon: 151.18 },
  CDG: { city: "Paris", country: "FR", lat: 49.01, lon: 2.55 },
};

export function isDomesticRoute(from: string, to: string): boolean {
  return MOCK_AIRPORTS[from]?.country === "VN" && MOCK_AIRPORTS[to]?.country === "VN";
}

function distanceKm(from: string, to: string): number {
  const a = MOCK_AIRPORTS[from];
  const b = MOCK_AIRPORTS[to];
  if (!a || !b) return 1100;
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// ---- Số ngẫu nhiên cố định theo khóa ----

function seededRandom(key: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Cộng phút vào "YYYY-MM-DDTHH:mm:ss" (giờ địa phương, không múi giờ như Tripota). */
function addMinutes(local: string, minutes: number): string {
  const d = new Date(`${local}Z`);
  d.setUTCMinutes(d.getUTCMinutes() + minutes);
  return d.toISOString().slice(0, 19);
}

// ---- Hãng và hạng vé ----

type Carrier = { code: string; hand: string; fares: { cls: string; checked: string; noRefund: boolean; factor: number }[] };

const CARRIERS: Record<string, Carrier> = {
  VJ: {
    code: "VJ",
    hand: "7kg",
    fares: [
      { cls: "E1", checked: "", noRefund: true, factor: 1 },
      { cls: "Y", checked: "20kg", noRefund: false, factor: 1.35 },
      { cls: "SB", checked: "40kg", noRefund: false, factor: 2.6 },
    ],
  },
  VN: {
    code: "VN",
    hand: "12kg",
    fares: [
      { cls: "P", checked: "", noRefund: true, factor: 1.25 },
      { cls: "K", checked: "23kg", noRefund: false, factor: 1.55 },
      { cls: "C", checked: "32kg", noRefund: false, factor: 3.2 },
    ],
  },
  QH: {
    code: "QH",
    hand: "7kg",
    fares: [
      { cls: "U", checked: "", noRefund: true, factor: 1.05 },
      { cls: "M", checked: "23kg", noRefund: false, factor: 1.4 },
    ],
  },
  VU: {
    code: "VU",
    hand: "7kg",
    fares: [
      { cls: "L", checked: "", noRefund: true, factor: 0.95 },
      { cls: "S", checked: "20kg", noRefund: false, factor: 1.3 },
    ],
  },
};

/** Hệ nào bán hãng nào trong dữ liệu mẫu. VJ: Vietjet; 1A (GDS): Vietnam Airlines, Bamboo, Vietravel. */
function carriersFor(system: string, domestic: boolean): Carrier[] {
  if (system === "1A") return domestic ? [CARRIERS.VN, CARRIERS.VN, CARRIERS.QH, CARRIERS.VU] : [CARRIERS.VN];
  return [CARRIERS.VJ];
}

const HUBS = ["HAN", "SGN", "BKK"];

/** Giá một người lớn cho một chiều, đã gồm thuế phí. */
function basePrice(from: string, to: string, date: string, rnd: () => number): number {
  const km = distanceKm(from, to);
  const days = Math.round((new Date(`${date}T00:00:00Z`).getTime() - Date.now()) / 86_400_000);
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  let price = 450_000 + km * 950;
  if (days <= 3) price *= 1.45;
  else if (days <= 10) price *= 1.2;
  if (weekday === 5 || weekday === 0) price *= 1.15;
  price *= 0.85 + rnd() * 0.5;
  return Math.round(price / 1_000) * 1_000;
}

function buildFlight(
  system: string,
  leg: number,
  from: string,
  to: string,
  date: string,
  carrier: Carrier,
  fare: Carrier["fares"][number],
  depMinutes: number,
  rnd: () => number,
  forceStop: boolean,
  flightValue: string,
) {
  const domestic = isDomesticRoute(from, to);
  const direct = Math.round(35 + distanceKm(from, to) / 13);
  const start = `${date}T${pad(Math.floor(depMinutes / 60))}:${pad(depMinutes % 60)}:00`;
  const number = () => String(domestic ? 100 + Math.floor(rnd() * 1300) : 800 + Math.floor(rnd() * 199));
  const seat = rnd() < 0.1 ? 0 : 1 + Math.floor(rnd() * 9);
  const segBase = { marketingCarrier: carrier.code, operatingCarrier: carrier.code, fareClass: fare.cls, cabinCode: fare.factor > 2 ? "C" : "Y", handBaggage: carrier.hand, freeBaggage: fare.checked };

  const hub = HUBS.find((h) => h !== from && h !== to);
  if (forceStop && hub) {
    const d1 = Math.round(35 + distanceKm(from, hub) / 13);
    const d2 = Math.round(35 + distanceKm(hub, to) / 13);
    const layover = 75 + Math.floor(rnd() * 150);
    const arr1 = addMinutes(start, d1);
    const dep2 = addMinutes(arr1, layover);
    const end = addMinutes(dep2, d2);
    return {
      flightId: leg,
      leg,
      startPoint: from,
      endPoint: to,
      startDate: start,
      endDate: end,
      duration: d1 + layover + d2,
      stopNum: 1,
      noRefund: fare.noRefund,
      flightValue,
      segments: [
        { ...segBase, seatAvl: seat, startPoint: from, endPoint: hub, startDate: start, endDate: arr1, flightNumber: number(), duration: d1 },
        { ...segBase, seatAvl: seat, startPoint: hub, endPoint: to, startDate: dep2, endDate: end, flightNumber: number(), duration: d2 },
      ],
    };
  }
  const end = addMinutes(start, direct);
  return {
    flightId: leg,
    leg,
    startPoint: from,
    endPoint: to,
    startDate: start,
    endDate: end,
    duration: direct,
    stopNum: 0,
    noRefund: fare.noRefund,
    flightValue,
    segments: [{ ...segBase, seatAvl: seat, startPoint: from, endPoint: to, startDate: start, endDate: end, flightNumber: number(), duration: direct }],
  };
}

export function mockSearch(system: string, input: SearchInput): SearchResponse {
  const rnd = seededRandom(`${system}|${input.from}|${input.to}|${input.departDate}|${input.returnDate ?? ""}`);
  const domestic = isDomesticRoute(input.from, input.to);
  const trunk = ["HAN", "SGN", "DAD"].includes(input.from) && ["HAN", "SGN", "DAD", "PQC", "CXR"].includes(input.to);
  const count = domestic ? (trunk ? 9 : 4) : system === "1A" ? 5 : 3;
  const carriers = carriersFor(system, domestic);

  const fareDatas = Array.from({ length: count }, (_, i) => {
    const carrier = carriers[i % carriers.length];
    const fare = carrier.fares[Math.floor(rnd() * carrier.fares.length * 0.999)];
    // Rải giờ cất cánh 05:30–22:00, làm tròn 5 phút.
    const dep = 330 + Math.floor(((i + rnd()) / count) * 990 / 5) * 5;
    const forceStop = !domestic && system === "1A" && i % 2 === 1;
    // Một lựa chọn mỗi lần tìm đổi giá khi kiểm tra lại, để thiết kế thông báo "giá đã thay đổi".
    const flightValue = i === 1 ? "mock:doi-gia" : "mock";
    const flights = [buildFlight(system, 1, input.from, input.to, input.departDate, carrier, fare, dep, rnd, forceStop, flightValue)];
    let priceAdt = Math.round((basePrice(input.from, input.to, input.departDate, rnd) * fare.factor * (forceStop ? 0.85 : 1)) / 1_000) * 1_000;
    if (input.returnDate) {
      const back = 360 + Math.floor(rnd() * 900 / 5) * 5;
      flights.push(buildFlight(system, 2, input.to, input.from, input.returnDate, carrier, fare, back, rnd, forceStop, flightValue));
      priceAdt += Math.round((basePrice(input.to, input.from, input.returnDate, rnd) * fare.factor) / 1_000) * 1_000;
    }
    const priceChd = Math.round((priceAdt * 0.9) / 1_000) * 1_000;
    const priceInf = domestic ? 160_000 * flights.length : Math.round((priceAdt * 0.15) / 1_000) * 1_000;
    return {
      fareDataId: i + 1,
      currency: "VND",
      adt: input.adt,
      chd: input.chd,
      inf: input.inf,
      priceAdt,
      priceChd,
      priceInf,
      totalPrice: priceAdt * input.adt + priceChd * input.chd + priceInf * input.inf,
      options: [{ optionId: 1, flights }],
    };
  });
  return [{ system, status: true, error: null, fareDatas }];
}

/** Tiền chênh khi kiểm tra lại lựa chọn mang "mock:doi-gia". */
export const MOCK_PRICE_CHANGE = 120_000;

// ---- Kịch bản lỗi (chỉ dữ liệu mẫu) ----

/**
 * Kịch bản chọn bằng email người liên hệ, ví dụ an+giucho-loi@vidu.vn.
 * - giucho-loi: hãng không giữ được chỗ.
 * - hethan-som: chỗ chỉ giữ 40 phút (thấy được nút thanh toán biến mất và đơn tự hết hạn).
 * - xuatve-loi: xuất vé thất bại chắc chắn.
 * - xuatve-chuaro: xuất vé không rõ kết quả; bấm "Kiểm tra" ở quản trị sẽ thấy đã xuất.
 * - giu-trangthai: worker không tự hủy hay xuất vé đơn này (dùng cho đơn mẫu tạo bằng lệnh seed).
 */
export const MOCK_SCENARIOS = ["giucho-loi", "hethan-som", "xuatve-loi", "xuatve-chuaro", "giu-trangthai"] as const;
export type MockScenario = (typeof MOCK_SCENARIOS)[number];

export function mockScenario(email: string | null | undefined): MockScenario | null {
  const e = (email ?? "").toLowerCase();
  return MOCK_SCENARIOS.find((s) => e.includes(s)) ?? null;
}

// ---- Giữ chỗ, xuất vé mẫu ----

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function mockBookingCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += LETTERS[Math.floor(Math.random() * LETTERS.length)];
  return s;
}

/** Giữ chỗ mẫu: hạn giữ 3 giờ (hethan-som: 40 phút), định dạng ISO không múi giờ (giờ VN) như Tripota. */
export function mockHold(totalAmount: number, now = new Date(), scenario: MockScenario | null = null) {
  if (scenario === "giucho-loi") {
    throw new TripotaError("Hãng báo hết chỗ cho lựa chọn này (dữ liệu mẫu)", "SOLD_OUT", 200);
  }
  const holdMs = scenario === "hethan-som" ? 40 * 60_000 : 3 * 3_600_000;
  const expires = new Date(now.getTime() + holdMs + 7 * 3_600_000).toISOString().slice(0, 19);
  return { status: true, bookingCode: mockBookingCode(), totalAmount, expirationDate: expires, timePurchase: expires };
}

export function mockTickets(passengers: { surname?: string; givenName?: string }[] = [{}]) {
  const base = Date.now().toString().slice(-9);
  return passengers.map((p, i) => ({
    ticketNumber: `738${base}${i}`,
    ticketType: "TKT",
    ticketStatus: "OPEN",
    surname: p.surname,
    givenName: p.givenName,
  }));
}

export function mockIssue(scenario: MockScenario | null, passengers?: { surname?: string; givenName?: string }[]) {
  if (scenario === "xuatve-loi") throw new TripotaError("Hãng từ chối xuất vé (dữ liệu mẫu)", "ISSUE_REJECTED", 200);
  if (scenario === "xuatve-chuaro") {
    const err = new Error("Hết thời gian chờ hãng phản hồi (dữ liệu mẫu)");
    err.name = "TimeoutError";
    throw err;
  }
  return mockTickets(passengers);
}
