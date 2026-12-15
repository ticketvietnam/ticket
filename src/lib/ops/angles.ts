import { db } from "@/lib/db";
import { isVnAirport } from "@/lib/flights/airports";
import type { FlightOffer } from "@/lib/tripota/types";
import type { StatsRange } from "./stats";

/**
 * Số liệu theo ba góc: tìm kiếm (SearchDaily), giữ chỗ (đơn tạo trong kỳ), xuất vé (đơn xuất trong kỳ).
 * Gom trong bộ nhớ từ các cột cần thiết: một đại lý nhỏ có vài nghìn đơn mỗi năm, khoảng tối đa 366 ngày.
 */

export type Count = { key: string; count: number };
export type Money = { key: string; orders: number; tickets: number; sale: number; fee: number };

export type SearchAngle = {
  total: number;
  found: number;
  roundTrip: number;
  domestic: number;
  pax: number;
  routes: Count[];
  airports: Count[];
};

export type OrderAngle = {
  orders: number;
  tickets: number;
  sale: number;
  net: number;
  fee: number;
  statuses: Count[];
  tripTypes: Money[];
  scopes: Money[];
  airlines: Money[];
  routes: Money[];
  airports: Count[];
  paxTypes: Count[];
};

export type Angles = { search: SearchAngle; hold: OrderAngle; issue: OrderAngle };

const TOP = 10;

export const TRIP_LABEL: Record<string, string> = { oneway: "Một chiều", roundtrip: "Khứ hồi", multi: "Nhiều chặng" };
export const SCOPE_LABEL: Record<string, string> = { domestic: "Nội địa", international: "Quốc tế" };

function bump(map: Map<string, number>, key: string, n = 1) {
  map.set(key, (map.get(key) ?? 0) + n);
}

function sorted(map: Map<string, number>, limit = TOP): Count[] {
  return [...map.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
    .slice(0, limit);
}

export function routeDomestic(route: string): boolean {
  const [a, b] = route.split("-");
  return isVnAirport(a) && isVnAirport(b);
}

export function summarizeSearches(rows: { route: string; count: number; found: number; roundTrip: number; pax: number }[]): SearchAngle {
  const routes = new Map<string, number>();
  const airports = new Map<string, number>();
  const out: SearchAngle = { total: 0, found: 0, roundTrip: 0, domestic: 0, pax: 0, routes: [], airports: [] };
  for (const r of rows) {
    out.total += r.count;
    out.found += r.found;
    out.roundTrip += r.roundTrip;
    out.pax += r.pax;
    if (routeDomestic(r.route)) out.domestic += r.count;
    bump(routes, r.route, r.count);
    for (const code of r.route.split("-")) if (code) bump(airports, code, r.count);
  }
  out.routes = sorted(routes);
  out.airports = sorted(airports);
  return out;
}

export type OrderForStats = {
  status: string;
  totalAmount: number;
  netAmount: number | null;
  serviceFee: number;
  itinerary: unknown;
  passengers: unknown;
  tickets: unknown;
};

function tripType(journeys: FlightOffer["journeys"]): string {
  if (journeys.length <= 1) return "oneway";
  if (journeys.length === 2 && journeys[0].from === journeys[1].to && journeys[0].to === journeys[1].from) return "roundtrip";
  return "multi";
}

/** Gom đơn theo trạng thái, loại hành trình, phạm vi, hãng, tuyến, sân bay. Số vé = số khách (giữ chỗ) hoặc số vé đã xuất. */
export function summarizeOrders(orders: OrderForStats[], countTickets: "passengers" | "tickets"): OrderAngle {
  const statuses = new Map<string, number>();
  const airports = new Map<string, number>();
  const paxTypes = new Map<string, number>();
  const groups = { tripTypes: new Map<string, Money>(), scopes: new Map<string, Money>(), airlines: new Map<string, Money>(), routes: new Map<string, Money>() };
  const out: OrderAngle = { orders: 0, tickets: 0, sale: 0, net: 0, fee: 0, statuses: [], tripTypes: [], scopes: [], airlines: [], routes: [], airports: [], paxTypes: [] };

  for (const o of orders) {
    const journeys = ((o.itinerary as FlightOffer | null)?.journeys ?? []) as FlightOffer["journeys"];
    const pax = (Array.isArray(o.passengers) ? o.passengers : []) as { type?: string }[];
    const tickets = Array.isArray(o.tickets) ? (o.tickets as { passengerType?: string | null }[]) : [];
    const n = countTickets === "tickets" ? tickets.length : pax.length;
    const domestic = journeys.length > 0 && journeys.every((j) => isVnAirport(j.from) && isVnAirport(j.to));
    const keys = {
      tripTypes: tripType(journeys),
      scopes: domestic ? "domestic" : "international",
      airlines: journeys[0]?.carriers?.[0]?.toUpperCase() ?? "?",
      routes: journeys[0] ? `${journeys[0].from}-${journeys[0].to}` : "?",
    };
    out.orders++;
    out.tickets += n;
    out.sale += o.totalAmount;
    out.net += o.netAmount ?? o.totalAmount - o.serviceFee;
    out.fee += o.serviceFee;
    bump(statuses, o.status);
    for (const j of journeys) {
      bump(airports, j.from);
      bump(airports, j.to);
    }
    const types = countTickets === "tickets" ? tickets.map((t) => t.passengerType) : pax.map((p) => p.type);
    for (const t of types) bump(paxTypes, (t ?? "ADT").toUpperCase());
    for (const g of Object.keys(groups) as (keyof typeof groups)[]) {
      const m = groups[g];
      const row = m.get(keys[g]) ?? { key: keys[g], orders: 0, tickets: 0, sale: 0, fee: 0 };
      row.orders++;
      row.tickets += n;
      row.sale += o.totalAmount;
      row.fee += o.serviceFee;
      m.set(keys[g], row);
    }
  }
  const bySale = (m: Map<string, Money>, limit = TOP) =>
    [...m.values()].sort((a, b) => b.orders - a.orders || b.sale - a.sale || a.key.localeCompare(b.key)).slice(0, limit);
  out.statuses = sorted(statuses, 20);
  out.tripTypes = bySale(groups.tripTypes);
  out.scopes = bySale(groups.scopes);
  out.airlines = bySale(groups.airlines);
  out.routes = bySale(groups.routes);
  out.airports = sorted(airports);
  out.paxTypes = sorted(paxTypes);
  return out;
}

const ORDER_SELECT = { status: true, totalAmount: true, netAmount: true, serviceFee: true, itinerary: true, passengers: true, tickets: true } as const;

export async function loadAngles(range: StatsRange, includeInternal = false): Promise<Angles> {
  const within = { gte: range.since, lt: range.until };
  const notInternal = includeInternal ? {} : { isInternal: false };
  const [searchRows, created, issued] = await Promise.all([
    db().searchDaily.findMany({ where: { day: { gte: new Date(range.from), lte: new Date(range.to) } } }),
    db().flightOrder.findMany({ where: { createdAt: within, ...notInternal }, select: ORDER_SELECT }),
    // Đơn đã hoàn tiền sau khi xuất vẫn tính vào kỳ xuất (vé đã xuất thật); chỉ lấy đơn có vé.
    db().flightOrder.findMany({ where: { issuedAt: within, status: { in: ["ISSUED", "REFUNDED"] }, ...notInternal }, select: ORDER_SELECT }),
  ]);
  return {
    search: summarizeSearches(searchRows),
    hold: summarizeOrders(created, "passengers"),
    issue: summarizeOrders(
      issued.filter((o) => Array.isArray(o.tickets) && o.tickets.length > 0),
      "tickets",
    ),
  };
}
