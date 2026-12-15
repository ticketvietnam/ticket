import type { FlightOffer } from "@/lib/tripota/types";
import { addDays } from "@/lib/flights/dates";

/** Khung giờ cất cánh chiều đi. */
export const TIME_SLOTS = [
  { id: "dem", label: "Đêm (00–06)", from: 0, to: 6 },
  { id: "sang", label: "Sáng (06–12)", from: 6, to: 12 },
  { id: "chieu", label: "Chiều (12–18)", from: 12, to: 18 },
  { id: "toi", label: "Tối (18–24)", from: 18, to: 24 },
] as const;

export type SortKey = "price" | "depart" | "duration";
export const SORT_LABEL: Record<SortKey, string> = { price: "Giá thấp nhất", depart: "Giờ đi sớm nhất", duration: "Bay nhanh nhất" };

export type ResultFilter = {
  /** Hãng được chọn; rỗng = mọi hãng. */
  carriers: string[];
  nonstop: boolean;
  /** Khung giờ chiều đi; rỗng = mọi giờ. */
  slots: string[];
};

export const EMPTY_FILTER: ResultFilter = { carriers: [], nonstop: false, slots: [] };

const hour = (iso: string) => Number(iso.slice(11, 13));
const totalDuration = (o: FlightOffer) => o.journeys.reduce((s, j) => s + (j.durationMin ?? 0), 0);

/** Các hãng có trong kết quả (để dựng bộ lọc), kèm giá thấp nhất. */
export function carrierFacets(offers: FlightOffer[]): { code: string; minPrice: number; count: number }[] {
  const map = new Map<string, { minPrice: number; count: number }>();
  for (const o of offers) {
    for (const c of new Set(o.journeys.flatMap((j) => j.carriers))) {
      const cur = map.get(c) ?? { minPrice: Infinity, count: 0 };
      map.set(c, { minPrice: Math.min(cur.minPrice, o.priceAdt), count: cur.count + 1 });
    }
  }
  return [...map].map(([code, v]) => ({ code, ...v })).sort((a, b) => a.minPrice - b.minPrice);
}

export function filterOffers(offers: FlightOffer[], f: ResultFilter): FlightOffer[] {
  return offers.filter((o) => {
    if (f.carriers.length && !o.journeys.every((j) => j.carriers.some((c) => f.carriers.includes(c)))) return false;
    if (f.nonstop && o.journeys.some((j) => j.stops > 0)) return false;
    if (f.slots.length) {
      const h = hour(o.journeys[0].departAt);
      if (!TIME_SLOTS.some((s) => f.slots.includes(s.id) && h >= s.from && h < s.to)) return false;
    }
    return true;
  });
}

export function sortOffers(offers: FlightOffer[], key: SortKey): FlightOffer[] {
  const by: Record<SortKey, (a: FlightOffer, b: FlightOffer) => number> = {
    price: (a, b) => a.priceAdt - b.priceAdt || a.journeys[0].departAt.localeCompare(b.journeys[0].departAt),
    depart: (a, b) => a.journeys[0].departAt.localeCompare(b.journeys[0].departAt) || a.priceAdt - b.priceAdt,
    duration: (a, b) => totalDuration(a) - totalDuration(b) || a.priceAdt - b.priceAdt,
  };
  return [...offers].sort(by[key]);
}

/** Điều kiện vé hiển thị trước khi khách giữ chỗ và thanh toán. */
export function fareConditions(j: FlightOffer["journeys"][number]): string[] {
  return [
    `Hạng đặt chỗ ${j.fareClass ?? "không rõ"}`,
    `Hành lý xách tay: ${j.handBaggage ?? "theo quy định hãng"}`,
    `Hành lý ký gửi: ${j.freeBaggage ?? "không bao gồm"}`,
    j.noRefund ? "Không được hoàn vé" : "Được hoàn vé, có phí theo quy định hãng",
    "Đổi chuyến, đổi ngày: theo điều kiện hạng vé, có phí và chênh lệch giá (nếu có)",
    "Không đổi tên hành khách sau khi xuất vé",
  ];
}

/**
 * Dải ngày quanh ngày đi đang xem: tối đa `around` ngày mỗi bên, không lùi trước hôm nay.
 * Luôn trả đủ 2*around+1 ngày khi có thể (thiếu bên trái thì bù bên phải).
 */
export function dateStrip(depart: string, today: string, around = 3): string[] {
  const back = today ? Math.min(around, Math.max(0, dayDiff(today, depart))) : around;
  const start = addDays(depart, -back);
  return Array.from({ length: around * 2 + 1 }, (_, i) => addDays(start, i));
}

/** Số ngày từ a đến b (b - a), theo lịch. */
export function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 86_400_000);
}

/** Chuyến hạ cánh sau nửa đêm: số ngày lệch so với ngày cất cánh (0 nếu cùng ngày). */
export function arrivalDayOffset(departAt: string, arriveAt: string): number {
  return dayDiff(departAt, arriveAt);
}

/** Đổi ngày đi trên dải ngày: khứ hồi thì giữ nguyên số đêm ở lại. */
export function shiftDepart<T extends { departDate: string; returnDate?: string }>(q: T, day: string): T {
  if (!q.returnDate) return { ...q, departDate: day };
  return { ...q, departDate: day, returnDate: addDays(q.returnDate, dayDiff(q.departDate, day)) };
}

/** "2g 05p" */
export function durationLabel(min: number | null | undefined): string {
  if (!min) return "";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}g${m ? ` ${String(m).padStart(2, "0")}p` : ""}` : `${m}p`;
}
