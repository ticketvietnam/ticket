import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { vnd } from "@/components/flights/format";
import { requireAdmin } from "@/lib/auth";
import { filterQuery, orderWhere, PAGE_SIZE, parseOrderFilter, type OrderFilter } from "@/lib/admin/order-query";
import { STATUS_LABEL } from "@/lib/booking/orders";
import { db } from "@/lib/db";
import type { FlightOffer } from "@/lib/tripota/types";
import { resendEmail } from "../actions";
import { OrderActions } from "./OrderActions";
import { can } from "@/lib/admin/roles";

export const metadata: Metadata = { title: "Đơn vé máy bay", robots: { index: false } };

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

const EMAIL_KIND: Record<string, string> = { hold: "Giữ chỗ", paid: "Đã thanh toán", issued: "Vé điện tử", refund: "Hoàn tiền" };
const EMAIL_STATUS: Record<string, string> = { PENDING: "chờ gửi", SENT: "đã gửi", FAILED: "lỗi", LOGGED: "chỉ ghi log" };

const box = "rounded border border-black/15 px-2 py-1";

export default function OrdersPage(props: PageProps<"/quan-tri/don-hang">) {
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
        <OrderList searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

function Filters({ f }: { f: OrderFilter }) {
  return (
    <form className="mt-4 flex flex-wrap items-end gap-2 text-sm" role="search" aria-label="Lọc đơn">
      <label>
        Tìm
        <input name="q" defaultValue={f.q ?? ""} placeholder="Mã đơn, PNR, số vé, SĐT, email, tên" className={`block w-72 ${box}`} />
      </label>
      <label>
        Tạo từ
        <input name="tu" type="date" defaultValue={f.from ?? ""} className={`block ${box}`} />
      </label>
      <label>
        đến
        <input name="den" type="date" defaultValue={f.to ?? ""} className={`block ${box}`} />
      </label>
      <label>
        Trạng thái
        <select name="tt" defaultValue={f.status ?? ""} className={`block ${box}`}>
          <option value="">Tất cả</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Hãng
        <input name="hang" defaultValue={f.airline ?? ""} maxLength={2} placeholder="VJ" className={`block w-16 ${box}`} />
      </label>
      <label className="flex items-center gap-1 self-center pt-4">
        <input type="checkbox" name="tatca" value="1" defaultChecked={f.all} /> Gồm đơn nội bộ, dữ liệu mẫu
      </label>
      <button className="rounded bg-brand px-3 py-1.5 text-white">Lọc</button>
      <Link href="/quan-tri/don-hang" className="py-1.5 underline">Bỏ lọc</Link>
    </form>
  );
}

async function OrderList({ searchParams }: { searchParams: PageProps<"/quan-tri/don-hang">["searchParams"] }) {
  const admin = await requireAdmin();
  const owner = admin.role === "owner";
  const ops = can(admin, "ops");
  const finance = can(admin, "finance");
  const f = parseOrderFilter(await searchParams);
  const where = orderWhere(f);
  const [total, sums, orders] = await Promise.all([
    db().flightOrder.count({ where }),
    db().flightOrder.aggregate({ where, _sum: { totalAmount: true, serviceFee: true, paidAmount: true } }),
    db().flightOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { emails: { orderBy: { createdAt: "asc" }, select: { id: true, kind: true, status: true, lastError: true, sentAt: true } } },
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <Filters f={f} />
      <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
        <span>
          <strong>{total.toLocaleString("vi-VN")}</strong> đơn · tổng {vnd.format(sums._sum.totalAmount ?? 0)} · đã thu{" "}
          {vnd.format(sums._sum.paidAmount ?? 0)}
          {finance && ` · phí DV ${vnd.format(sums._sum.serviceFee ?? 0)}`}
        </span>
        {total > 0 && finance && (
          <a href={`/quan-tri/don-hang/xuat-csv${filterQuery(f)}`} className="ml-auto rounded border border-brand px-3 py-1 text-brand">
            Xuất CSV (Excel)
          </a>
        )}
      </div>
      {orders.length === 0 ? (
        <p className="mt-6 text-muted">Không có đơn nào khớp bộ lọc.</p>
      ) : (
        <OrderTable orders={orders} owner={owner} ops={ops} finance={finance} />
      )}
      {pages > 1 && (
        <nav aria-label="Phân trang" className="mt-4 flex items-center gap-3 text-sm">
          {f.page > 1 && <Link href={`/quan-tri/don-hang${filterQuery(f, { trang: f.page - 1 })}`} className="underline">← Trước</Link>}
          <span>Trang {f.page}/{pages}</span>
          {f.page < pages && <Link href={`/quan-tri/don-hang${filterQuery(f, { trang: f.page + 1 })}`} className="underline">Sau →</Link>}
        </nav>
      )}
    </>
  );
}

type Row = Prisma.FlightOrderGetPayload<{
  include: { emails: { select: { id: true; kind: true; status: true; lastError: true; sentAt: true } } };
}>;

function OrderTable({ orders, owner, ops, finance }: { orders: Row[]; owner: boolean; ops: boolean; finance: boolean }) {
  return (
    <table className="mt-4 w-full text-left text-sm">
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
                <Link href={`/quan-tri/don-hang/${o.code}`} className="block font-mono underline">{o.code}</Link>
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
                {finance && o.serviceFee > 0 && <div className="text-xs text-muted">phí DV {vnd.format(o.serviceFee)}</div>}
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
                <OrderActions o={o} owner={owner} ops={ops} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
