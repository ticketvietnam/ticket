import { parseOrderFilter } from "@/lib/admin/order-query";
import { matchTicket, TICKET_ORDER_MAX, ticketOrderWhere, ticketRows } from "@/lib/admin/ticket-rows";
import { db } from "@/lib/db";

/** Vé theo bộ lọc, mới xuất trước. Dùng chung cho trang và file CSV. */
export async function loadTickets(sp: Record<string, string | string[] | undefined>) {
  const filter = parseOrderFilter(sp);
  const orders = await db().flightOrder.findMany({
    where: ticketOrderWhere(filter),
    orderBy: { issuedAt: "desc" },
    take: TICKET_ORDER_MAX,
    select: {
      code: true, bookingCode: true, system: true, status: true, issuedAt: true, totalAmount: true,
      serviceFee: true, feeRule: true, itinerary: true, passengers: true, tickets: true,
    },
  });
  const rows = ticketRows(orders).filter((r) => matchTicket(r, filter.q));
  return { filter, rows, truncated: orders.length === TICKET_ORDER_MAX };
}
