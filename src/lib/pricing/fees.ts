import { AIRPORTS } from "@/lib/flights/airports";
import type { FlightOffer } from "@/lib/tripota/types";

/**
 * Phí dịch vụ cộng vào giá nhập Tripota (hàm thuần, để test).
 * Mức của chính sách tính cho mỗi khách mỗi chiều bay; khứ hồi tính hai lần.
 */

export const FEE_SCOPES = ["ALL", "DOMESTIC", "INTERNATIONAL"] as const;
export type FeeScope = (typeof FEE_SCOPES)[number];
export const SCOPE_LABEL: Record<FeeScope, string> = { ALL: "Mọi chặng", DOMESTIC: "Nội địa", INTERNATIONAL: "Quốc tế" };

export type FeeRule = {
  id: string;
  name: string;
  active: boolean;
  airline: string | null;
  scope: string;
  adt: number;
  chd: number;
  inf: number;
  validFrom: Date | null;
  validTo: Date | null;
  priority: number;
};

/** Phí của một lựa chọn chuyến bay, lưu kèm lựa chọn và chụp vào đơn. */
export type OfferFee = {
  /** Tổng phí cho cả đơn (mọi khách, mọi chiều). */
  total: number;
  /** Phí mỗi khách theo loại, đã nhân số chiều. */
  perPax: { adt: number; chd: number; inf: number };
  rule: { id: string; name: string } | null;
};

export const NO_FEE: OfferFee = { total: 0, perPax: { adt: 0, chd: 0, inf: 0 }, rule: null };

const VN = new Set(AIRPORTS.filter((a) => a.country === "VN").map((a) => a.code));

/** Nội địa khi mọi điểm đi, điểm đến đều là sân bay Việt Nam. */
export function isDomesticOffer(offer: Pick<FlightOffer, "journeys">): boolean {
  return offer.journeys.length > 0 && offer.journeys.every((j) => VN.has(j.from) && VN.has(j.to));
}

/** Hãng bán của chặng đầu, ví dụ VJ. */
export function offerAirline(offer: Pick<FlightOffer, "journeys">): string | null {
  return offer.journeys[0]?.carriers[0]?.toUpperCase() ?? null;
}

/** Chính sách khớp cụ thể nhất, hoặc null. */
export function pickRule(rules: FeeRule[], airline: string | null, domestic: boolean, now: Date): FeeRule | null {
  const scope: FeeScope = domestic ? "DOMESTIC" : "INTERNATIONAL";
  const t = now.getTime();
  let best: FeeRule | null = null;
  let bestScore = -Infinity;
  for (const r of rules) {
    if (!r.active) continue;
    if (r.airline && r.airline.toUpperCase() !== airline) continue;
    if (r.scope !== "ALL" && r.scope !== scope) continue;
    if (r.validFrom && r.validFrom.getTime() > t) continue;
    if (r.validTo && r.validTo.getTime() < t) continue;
    // Hãng cụ thể > phạm vi cụ thể > ưu tiên. Hòa nhau thì lấy id nhỏ hơn cho ổn định.
    const score = (r.airline ? 2e9 : 0) + (r.scope !== "ALL" ? 1e9 : 0) + Math.max(-1e8, Math.min(1e8, r.priority));
    if (score > bestScore || (score === bestScore && best && r.id < best.id)) {
      best = r;
      bestScore = score;
    }
  }
  return best;
}

export function feeFor(
  rules: FeeRule[],
  offer: Pick<FlightOffer, "journeys">,
  pax: { adt: number; chd: number; inf: number },
  now = new Date(),
): OfferFee {
  const rule = pickRule(rules, offerAirline(offer), isDomesticOffer(offer), now);
  if (!rule) return NO_FEE;
  const legs = Math.max(1, offer.journeys.length);
  const perPax = { adt: rule.adt * legs, chd: rule.chd * legs, inf: rule.inf * legs };
  const total = perPax.adt * pax.adt + perPax.chd * pax.chd + perPax.inf * pax.inf;
  return { total, perPax, rule: { id: rule.id, name: rule.name } };
}

/** Lựa chọn với giá bán (giá nhập + phí) để hiển thị cho khách. */
export function withFee<T extends Pick<FlightOffer, "priceAdt" | "totalPrice">>(offer: T, fee: OfferFee | undefined): T {
  if (!fee || fee.total === 0) return offer;
  return { ...offer, priceAdt: offer.priceAdt + fee.perPax.adt, totalPrice: offer.totalPrice + fee.total };
}

export type RuleInput = {
  name: string;
  airline: string | null;
  scope: FeeScope;
  adt: number;
  chd: number;
  inf: number;
  validFrom: Date | null;
  validTo: Date | null;
  priority: number;
};

/** Mức phí tối đa mỗi khách mỗi chiều, chặn gõ nhầm thêm số 0. */
export const MAX_FEE = 5_000_000;

/** Đọc form chính sách. Trả lỗi tiếng Việt hoặc dữ liệu đã chuẩn hoá. */
export function parseRuleForm(get: (k: string) => string | null): { error: string } | { value: RuleInput } {
  const name = (get("name") ?? "").trim();
  if (name.length < 2 || name.length > 80) return { error: "Tên chính sách từ 2 đến 80 ký tự." };
  const airlineRaw = (get("airline") ?? "").trim().toUpperCase();
  if (airlineRaw && !/^[A-Z0-9]{2}$/.test(airlineRaw)) return { error: "Mã hãng gồm 2 ký tự, ví dụ VJ. Để trống = mọi hãng." };
  const scope = (get("scope") ?? "ALL") as FeeScope;
  if (!FEE_SCOPES.includes(scope)) return { error: "Phạm vi không hợp lệ." };
  const money = (k: string) => {
    const s = (get(k) ?? "").replace(/[.,\s]/g, "");
    if (s === "") return 0;
    return /^\d+$/.test(s) ? Number(s) : NaN;
  };
  const adt = money("adt");
  const chd = money("chd");
  const inf = money("inf");
  for (const [label, v] of [["người lớn", adt], ["trẻ em", chd], ["em bé", inf]] as const) {
    if (!Number.isInteger(v) || v < 0 || v > MAX_FEE) return { error: `Phí ${label} phải là số đồng từ 0 đến ${MAX_FEE.toLocaleString("vi-VN")}.` };
  }
  const date = (k: string, endOfDay: boolean) => {
    const s = (get(k) ?? "").trim();
    if (!s) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
    return new Date(`${s}T${endOfDay ? "23:59:59.999" : "00:00:00"}+07:00`);
  };
  const validFrom = date("validFrom", false);
  const validTo = date("validTo", true);
  if (validFrom === undefined || validTo === undefined) return { error: "Ngày dạng YYYY-MM-DD." };
  if (validFrom && validTo && validTo < validFrom) return { error: "Ngày hết hạn phải sau ngày hiệu lực." };
  const priority = Number((get("priority") ?? "0").trim() || "0");
  if (!Number.isInteger(priority) || Math.abs(priority) > 1000) return { error: "Ưu tiên là số nguyên từ -1000 đến 1000." };
  return { value: { name, airline: airlineRaw || null, scope, adt, chd, inf, validFrom, validTo, priority } };
}
