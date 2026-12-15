import type { Prisma } from "@/generated/prisma/client";
import type { PassengerInput } from "@/lib/booking/passengers";
import type { FlightOffer, Ticket } from "@/lib/tripota/types";
import type { OrderFilter } from "./order-query";

/**
 * Bảng vé xuất: mỗi dòng một vé, dựng từ JSON tickets của đơn (không thêm bảng, không phải đồng bộ).
 * Tripota chỉ trả tổng tiền cả đơn nên giá nhập không chia theo vé; phí dịch vụ thì chia đúng theo loại khách.
 */
export type TicketRow = {
  issuedAt: Date | null;
  orderCode: string;
  bookingCode: string | null;
  system: string;
  airline: string;
  ticketNumber: string;
  name: string;
  paxType: string;
  ticketType: string;
  ticketStatus: string;
  route: string;
  flights: string;
  departAt: string;
  fareClass: string;
  serviceFee: number;
  orderTotal: number;
  orderStatus: string;
  ticketsInOrder: number;
};

type OrderForTickets = {
  code: string;
  bookingCode: string | null;
  system: string;
  status: string;
  issuedAt: Date | null;
  totalAmount: number;
  serviceFee: number;
  feeRule: unknown;
  itinerary: unknown;
  passengers: unknown;
  tickets: unknown;
};

export const PAX_LABEL: Record<string, string> = { ADT: "Người lớn", CHD: "Trẻ em", INF: "Em bé" };

export function ticketRows(orders: OrderForTickets[]): TicketRow[] {
  const rows: TicketRow[] = [];
  for (const o of orders) {
    const tickets = (Array.isArray(o.tickets) ? o.tickets : []) as Ticket[];
    if (!tickets.length) continue;
    const offer = o.itinerary as FlightOffer;
    const pax = (Array.isArray(o.passengers) ? o.passengers : []) as PassengerInput[];
    const perPax = (o.feeRule as { perPax?: Record<string, number> } | null)?.perPax;
    const j = offer.journeys ?? [];
    tickets.forEach((t, i) => {
      const p = pax.find((x) => x.surname === t.surname && x.givenName === t.givenName) ?? pax[i];
      const type = (t.passengerType ?? p?.type ?? "ADT").toUpperCase();
      const key = type === "CHD" ? "chd" : type === "INF" ? "inf" : "adt";
      rows.push({
        issuedAt: o.issuedAt,
        orderCode: o.code,
        bookingCode: o.bookingCode,
        system: o.system,
        airline: j[0]?.carriers?.[0] ?? "",
        ticketNumber: t.ticketNumber ?? "",
        name: [t.surname ?? p?.surname, t.givenName ?? p?.givenName].filter(Boolean).join(" "),
        paxType: type,
        ticketType: t.ticketType ?? "",
        ticketStatus: t.ticketStatus ?? "",
        route: j.map((x) => `${x.from}-${x.to}`).join(" / "),
        flights: j.map((x) => x.flightNumbers.join("+")).join(" / "),
        departAt: j.map((x) => x.departAt.slice(0, 16).replace("T", " ")).join(" / "),
        fareClass: j.map((x) => x.fareClass ?? "").join(" / "),
        // Đơn cũ không có bản chụp mức theo khách: chia đều phí của đơn.
        serviceFee: perPax ? (perPax[key] ?? 0) : Math.round(o.serviceFee / tickets.length),
        orderTotal: o.totalAmount,
        orderStatus: o.status,
        ticketsInOrder: tickets.length,
      });
    });
  }
  return rows;
}

/** Điều kiện lấy đơn có vé; ngày lọc theo lúc xuất vé. */
export function ticketOrderWhere(f: OrderFilter): Prisma.FlightOrderWhereInput {
  // Đơn chưa có vé (đang xuất, lỗi) vẫn có issuedAt: ticketRows bỏ qua.
  const and: Prisma.FlightOrderWhereInput[] = [{ issuedAt: { not: null } }];
  const issuedAt: Prisma.DateTimeNullableFilter = {};
  if (f.from) issuedAt.gte = new Date(`${f.from}T00:00:00+07:00`);
  if (f.to) issuedAt.lte = new Date(`${f.to}T23:59:59.999+07:00`);
  if (f.from || f.to) and.push({ issuedAt });
  if (f.airline) and.push({ itinerary: { path: ["journeys", "0", "carriers", "0"], equals: f.airline } });
  if (!f.all) and.push({ isInternal: false, mode: "live" });
  return { AND: and };
}

/** Lọc theo ô tìm: số vé, PNR, mã đơn, tên khách (không dấu). */
export function matchTicket(r: TicketRow, q: string | null): boolean {
  if (!q) return true;
  const s = q.trim().toUpperCase();
  return [r.ticketNumber, r.bookingCode ?? "", r.orderCode, r.name].some((v) => v.toUpperCase().includes(s));
}

/** Giới hạn số đơn đọc một lần cho bảng vé (đủ cho vài năm của một đại lý nhỏ; cần hơn thì lọc ngày). */
export const TICKET_ORDER_MAX = 5_000;
