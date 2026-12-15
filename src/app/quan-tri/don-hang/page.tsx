import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { vnd } from "@/components/flights/format";
import { requireAdmin } from "@/lib/auth";
import { STATUS_LABEL } from "@/lib/booking/orders";
import { db } from "@/lib/db";
import type { FlightOffer } from "@/lib/tripota/types";
import { approveIssue, cancelOrder, closeStuckOrder, confirmManualPayment, refreshOrder, resendEmail } from "../actions";

export const metadata: Metadata = { title: "Đơn vé máy bay", robots: { index: false } };

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

const EMAIL_KIND: Record<string, string> = { hold: "Giữ chỗ", paid: "Đã thanh toán", issued: "Vé điện tử", refund: "Hoàn tiền" };
const EMAIL_STATUS: Record<string, string> = { PENDING: "chờ gửi", SENT: "đã gửi", FAILED: "lỗi", LOGGED: "chỉ ghi log" };

export default function OrdersPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <p className="text-sm">
        <Link href="/quan-tri" className="underline">← Quản trị</Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold">Đơn vé máy bay</h1>
      <p className="mt-1 text-sm">
        Hoàn tiền, xuất vé lỗi và yêu cầu của khách: <Link href="/quan-tri/yeu-cau" className="underline">Đổi/hoàn vé</Link>
      </p>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <OrderList />
      </Suspense>
    </main>
  );
}

async function OrderList() {
  const admin = await requireAdmin();
  const owner = admin.role === "owner";
  const orders = await db().flightOrder.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { emails: { orderBy: { createdAt: "asc" }, select: { id: true, kind: true, status: true, lastError: true, sentAt: true } } },
  });
  if (orders.length === 0) return <p className="mt-6 text-muted">Chưa có đơn nào.</p>;

  return (
    <table className="mt-6 w-full text-left text-sm">
      <thead className="text-muted">
        <tr>
          <th className="py-1">Đơn</th>
          <th>Tạo lúc</th>
          <th>Hành trình</th>
          <th>Khách</th>
          <th>Tổng</th>
          <th>Trạng thái</th>
          <th>Giữ tới</th>
          <th>Email</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {orders.map((o) => {
          const offer = o.itinerary as unknown as FlightOffer;
          return (
            <tr key={o.id} className="border-t border-black/10 align-top">
              <td className="py-2">
                <div className="font-mono">{o.code}</div>
                {o.accessToken && (
                  <Link
                    href={`/ve-may-bay/don/${o.code}?t=${encodeURIComponent(o.accessToken)}`}
                    className="text-xs underline"
                    target="_blank"
                  >
                    xem như khách
                  </Link>
                )}
                <div className="text-xs text-muted">
                  {o.system} {o.bookingCode ?? ""} {o.mode === "mock" ? "· mẫu" : ""} {o.isInternal ? "· nội bộ" : ""}
                </div>
              </td>
              <td>{fmt.format(o.createdAt)}</td>
              <td>
                {offer.journeys.map((j) => (
                  <div key={j.leg}>
                    {j.from}→{j.to} {j.departAt.slice(0, 16).replace("T", " ")} {j.flightNumbers.join(",")}
                  </div>
                ))}
              </td>
              <td>
                {o.contactName}
                <div className="text-xs text-muted">{o.contactPhone}</div>
              </td>
              <td>
                {vnd.format(o.totalAmount)}
                {o.serviceFee > 0 && <div className="text-xs text-muted">phí DV {vnd.format(o.serviceFee)}</div>}
                {o.refundedAmount > 0 && <div className="text-xs text-muted">đã hoàn {vnd.format(o.refundedAmount)}</div>}
              </td>
              <td>
                {STATUS_LABEL[o.status] ?? o.status}
                {o.lastError && <div className="max-w-xs text-xs text-red-700">{o.lastError}</div>}
              </td>
              <td>{o.holdExpiresAt ? fmt.format(o.holdExpiresAt) : ""}</td>
              <td className="text-xs">
                {o.emails.map((e) => (
                  <div key={e.id} title={e.lastError ?? (e.sentAt ? fmt.format(e.sentAt) : "")}>
                    {EMAIL_KIND[e.kind] ?? (e.kind.startsWith("req:") ? "Yêu cầu đổi/hoàn" : e.kind.startsWith("refund:") ? "Đã hoàn tiền" : e.kind.startsWith("invoice:") ? "Hóa đơn" : e.kind)}:{" "}
                    <span className={e.status === "FAILED" ? "text-red-700" : e.status === "SENT" ? "text-green-700" : "text-muted"}>
                      {EMAIL_STATUS[e.status] ?? e.status}
                    </span>
                    {owner && e.status !== "PENDING" && (
                      <form action={resendEmail} className="ml-1 inline">
                        <input type="hidden" name="emailId" value={e.id} />
                        <button className="underline">gửi lại</button>
                      </form>
                    )}
                  </div>
                ))}
              </td>
              <td className="whitespace-nowrap">
                {o.bookingCode && (
                  <form action={refreshOrder} className="inline">
                    <input type="hidden" name="id" value={o.id} />
                    <button className="underline">Kiểm tra</button>
                  </form>
                )}
                {o.status === "HOLD_PENDING" && (
                  <form action={closeStuckOrder} className="inline">
                    <input type="hidden" name="id" value={o.id} />
                    <button className="underline" title="Sau khi đã kiểm tra trên Tripota: không có chỗ giữ, hoặc đã hủy tay">
                      Đã kiểm tra, đóng đơn
                    </button>
                  </form>
                )}
                {o.status === "HELD" && (
                  <form action={cancelOrder} className="ml-3 inline">
                    <input type="hidden" name="id" value={o.id} />
                    <button className="text-red-700 underline">Hủy chỗ</button>
                  </form>
                )}
                {owner && o.status === "HELD" && (
                  <form action={confirmManualPayment} className="mt-2 flex gap-1">
                    <input type="hidden" name="id" value={o.id} />
                    <input name="ref" required placeholder="Mã giao dịch CK" className="w-32 rounded border border-black/15 px-1 text-xs" />
                    <button className="text-xs underline">Đã nhận CK</button>
                  </form>
                )}
                {owner && o.status === "PAID" && !o.issueApprovedBy && o.lastError?.includes("duyệt tay") && (
                  <form action={approveIssue} className="mt-2">
                    <input type="hidden" name="id" value={o.id} />
                    <button className="text-xs text-green-700 underline">Duyệt xuất vé</button>
                  </form>
                )}
                {o.tickets && (
                  <div className="mt-1 font-mono text-xs">
                    {(o.tickets as { ticketNumber?: string }[]).map((t) => t.ticketNumber).join(", ")}
                  </div>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
