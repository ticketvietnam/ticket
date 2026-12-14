import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { vnd } from "@/components/flights/format";
import { requireAdmin } from "@/lib/auth";
import { STATUS_LABEL } from "@/lib/booking/orders";
import { db } from "@/lib/db";
import type { FlightOffer } from "@/lib/tripota/types";
import { approveIssue, cancelOrder, confirmManualPayment, refreshOrder } from "../actions";

export const metadata: Metadata = { title: "Đơn vé máy bay", robots: { index: false } };

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

export default function OrdersPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <p className="text-sm">
        <Link href="/quan-tri" className="underline">← Quản trị</Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold">Đơn vé máy bay</h1>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <OrderList />
      </Suspense>
    </main>
  );
}

async function OrderList() {
  const admin = await requireAdmin();
  const owner = admin.role === "owner";
  const orders = await db().flightOrder.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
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
              <td>{vnd.format(o.totalAmount)}</td>
              <td>
                {STATUS_LABEL[o.status] ?? o.status}
                {o.lastError && <div className="max-w-xs text-xs text-red-700">{o.lastError}</div>}
              </td>
              <td>{o.holdExpiresAt ? fmt.format(o.holdExpiresAt) : ""}</td>
              <td className="whitespace-nowrap">
                {o.bookingCode && (
                  <form action={refreshOrder} className="inline">
                    <input type="hidden" name="id" value={o.id} />
                    <button className="underline">Kiểm tra</button>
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
