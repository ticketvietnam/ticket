import { can } from "@/lib/admin/roles";
import { currentAdmin } from "@/lib/auth";
import { csvLine } from "@/lib/admin/order-query";
import { PAX_LABEL } from "@/lib/admin/ticket-rows";
import { STATUS_LABEL } from "@/lib/booking/orders";
import { audit } from "@/lib/ops/audit";
import { clientIp } from "@/lib/rate-limit";
import { loadTickets } from "../data";

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

/** Bảng vé xuất dạng CSV cho kế toán (UTF-8 có BOM để Excel đọc đúng tiếng Việt). */
export async function GET(request: Request) {
  const admin = await currentAdmin();
  if (!admin || admin.mustChangePassword) return new Response("Cần đăng nhập quản trị.", { status: 401 });
  if (!can(admin, "finance")) return new Response("Không đủ quyền xuất dữ liệu.", { status: 403 });
  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const { rows } = await loadTickets(sp);
  await audit({ actor: admin.email, action: "ticket.export", detail: { ...sp, rows: rows.length }, ip: clientIp(request.headers) });
  const lines = [
    csvLine([
      "Xuất lúc", "Số vé", "Hành khách", "Loại khách", "Loại vé", "Tình trạng vé", "Mã đơn", "PNR", "Hệ", "Hãng", "Hành trình",
      "Số hiệu", "Khởi hành", "Hạng đặt chỗ", "Phí dịch vụ (vé)", "Tổng đơn", "Số vé trong đơn", "Trạng thái đơn",
    ]),
    ...rows.map((r) =>
      csvLine([
        r.issuedAt ? fmt.format(r.issuedAt) : "", r.ticketNumber, r.name, PAX_LABEL[r.paxType] ?? r.paxType, r.ticketType, r.ticketStatus,
        r.orderCode, r.bookingCode, r.system, r.airline, r.route, r.flights, r.departAt, r.fareClass, r.serviceFee, r.orderTotal,
        r.ticketsInOrder, STATUS_LABEL[r.orderStatus] ?? r.orderStatus,
      ]),
    ),
  ];
  const day = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  return new Response("﻿" + lines.join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="ve-xuat-${day}.csv"`,
      "cache-control": "no-store",
    },
  });
}
