import { can } from "@/lib/admin/roles";
import { currentAdmin } from "@/lib/auth";
import { csvLine, EXPORT_MAX, orderWhere, parseOrderFilter } from "@/lib/admin/order-query";
import { STATUS_LABEL } from "@/lib/booking/orders";
import { db } from "@/lib/db";
import { audit } from "@/lib/ops/audit";
import { clientIp } from "@/lib/rate-limit";
import type { FlightOffer } from "@/lib/tripota/types";

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
const when = (d: Date | null) => (d ? fmt.format(d) : "");

/** Xuất danh sách đơn theo đúng bộ lọc đang xem, dạng CSV mở được bằng Excel (UTF-8 có BOM). */
export async function GET(request: Request) {
  const admin = await currentAdmin();
  if (!admin || admin.mustChangePassword) return new Response("Cần đăng nhập quản trị.", { status: 401 });
  if (!can(admin, "finance")) return new Response("Không đủ quyền xuất dữ liệu.", { status: 403 });
  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const filter = parseOrderFilter(sp);
  const orders = await db().flightOrder.findMany({
    where: orderWhere(filter),
    orderBy: { createdAt: "desc" },
    take: EXPORT_MAX,
  });
  await audit({ actor: admin.email, action: "order.export", detail: { ...sp, rows: orders.length }, ip: clientIp(request.headers) });

  const head = [
    "Mã đơn", "Tạo lúc", "Trạng thái", "Hệ", "PNR", "Hãng", "Hành trình", "Số hiệu", "Khởi hành", "Người liên hệ", "SĐT", "Email",
    "Số khách", "Giá nhập", "Phí dịch vụ", "Tổng tiền", "Đã thu", "Thu lúc", "Đã hoàn", "Số vé", "Xuất vé lúc", "Nội bộ", "Dữ liệu mẫu",
  ];
  const lines = [csvLine(head)];
  for (const o of orders) {
    const offer = o.itinerary as unknown as FlightOffer;
    const j = offer.journeys ?? [];
    const tickets = ((o.tickets as { ticketNumber?: string }[] | null) ?? []).map((t) => t.ticketNumber).filter(Boolean);
    lines.push(
      csvLine([
        o.code,
        when(o.createdAt),
        STATUS_LABEL[o.status] ?? o.status,
        o.system,
        o.bookingCode,
        j[0]?.carriers?.[0] ?? "",
        j.map((x) => `${x.from}-${x.to}`).join(" / "),
        j.map((x) => x.flightNumbers.join("+")).join(" / "),
        j.map((x) => x.departAt.slice(0, 16).replace("T", " ")).join(" / "),
        o.contactName,
        o.contactPhone,
        o.contactEmail,
        (o.passengers as unknown[]).length,
        o.netAmount,
        o.serviceFee,
        o.totalAmount,
        o.paidAmount,
        when(o.paidAt),
        o.refundedAmount,
        tickets.join(" "),
        when(o.issuedAt),
        o.isInternal ? "có" : "",
        o.mode === "mock" ? "có" : "",
      ]),
    );
  }
  const day = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  return new Response("﻿" + lines.join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="don-hang-${day}.csv"`,
      "cache-control": "no-store",
    },
  });
}
