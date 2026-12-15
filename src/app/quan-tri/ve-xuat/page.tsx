import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { vnd } from "@/components/flights/format";
import { filterQuery } from "@/lib/admin/order-query";
import { PAX_LABEL } from "@/lib/admin/ticket-rows";
import { requireAdmin } from "@/lib/auth";
import { STATUS_LABEL } from "@/lib/booking/orders";
import { loadTickets } from "./data";

export const metadata: Metadata = { title: "Vé đã xuất", robots: { index: false } };

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
const box = "rounded border border-black/15 px-2 py-1";
const PAGE = 100;

export default function TicketsPage(props: PageProps<"/quan-tri/ve-xuat">) {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">
      <p className="text-sm">
        <Link href="/quan-tri" className="underline">← Quản trị</Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold">Vé đã xuất</h1>
      <p className="mt-1 text-sm text-muted">Mỗi dòng một vé, lọc theo ngày xuất vé. Dùng để đối chiếu với Tripota và báo cáo kế toán.</p>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <Tickets searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function Tickets({ searchParams }: { searchParams: PageProps<"/quan-tri/ve-xuat">["searchParams"] }) {
  await requireAdmin({ can: "finance" });
  const { filter: f, rows, truncated } = await loadTickets(await searchParams);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const page = Math.min(f.page, pages);
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);
  const fee = rows.reduce((s, r) => s + r.serviceFee, 0);
  const byAirline = new Map<string, number>();
  for (const r of rows) byAirline.set(r.airline, (byAirline.get(r.airline) ?? 0) + 1);

  return (
    <>
      <form className="mt-4 flex flex-wrap items-end gap-2 text-sm" role="search" aria-label="Lọc vé">
        <label>
          Tìm
          <input name="q" defaultValue={f.q ?? ""} placeholder="Số vé, PNR, mã đơn, tên khách" className={`block w-64 ${box}`} />
        </label>
        <label>
          Xuất từ
          <input name="tu" type="date" defaultValue={f.from ?? ""} className={`block ${box}`} />
        </label>
        <label>
          đến
          <input name="den" type="date" defaultValue={f.to ?? ""} className={`block ${box}`} />
        </label>
        <label>
          Hãng
          <input name="hang" defaultValue={f.airline ?? ""} maxLength={2} placeholder="VJ" className={`block w-16 ${box}`} />
        </label>
        <label className="flex items-center gap-1 self-center pt-4">
          <input type="checkbox" name="tatca" value="1" defaultChecked={f.all} /> Gồm đơn nội bộ, dữ liệu mẫu
        </label>
        <button className="rounded bg-brand px-3 py-1.5 text-white">Lọc</button>
        <Link href="/quan-tri/ve-xuat" className="py-1.5 underline">Bỏ lọc</Link>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
        <span>
          <strong>{rows.length.toLocaleString("vi-VN")}</strong> vé · phí dịch vụ {vnd.format(fee)}
          {byAirline.size > 0 && (
            <span className="text-muted">
              {" "}· {[...byAirline].sort((a, b) => b[1] - a[1]).map(([a, n]) => `${a || "?"} ${n}`).join(", ")}
            </span>
          )}
        </span>
        {rows.length > 0 && (
          <a href={`/quan-tri/ve-xuat/xuat-csv${filterQuery(f)}`} className="ml-auto rounded border border-brand px-3 py-1 text-brand">
            Xuất CSV (Excel)
          </a>
        )}
      </div>
      {truncated && <p className="mt-2 text-sm text-amber-700">Quá nhiều đơn: chỉ đọc 5.000 đơn mới nhất. Lọc theo ngày để xem đủ.</p>}

      {shown.length === 0 ? (
        <p className="mt-6 text-muted">Không có vé nào khớp bộ lọc.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm [&_td]:pr-3 [&_th]:pr-3">
            <thead className="text-muted">
              <tr>
                <th className="py-1">Xuất lúc</th>
                <th>Số vé</th>
                <th>Hành khách</th>
                <th>Loại</th>
                <th>Đơn / PNR</th>
                <th>Hãng</th>
                <th>Hành trình</th>
                <th>Khởi hành</th>
                <th>Hạng</th>
                <th className="text-right">Phí DV</th>
                <th>Trạng thái đơn</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={`${r.orderCode}-${r.ticketNumber}-${r.name}`} className="border-t border-black/10 align-top">
                  <td className="py-1 whitespace-nowrap">{r.issuedAt ? fmt.format(r.issuedAt) : ""}</td>
                  <td className="font-mono">{r.ticketNumber}</td>
                  <td>{r.name}</td>
                  <td>{PAX_LABEL[r.paxType] ?? r.paxType}</td>
                  <td>
                    <Link href={`/quan-tri/don-hang/${r.orderCode}`} className="font-mono underline">{r.orderCode}</Link>
                    <span className="block font-mono text-xs text-muted">{r.system} {r.bookingCode}</span>
                  </td>
                  <td>{r.airline} {r.flights}</td>
                  <td>{r.route}</td>
                  <td className="whitespace-nowrap">{r.departAt}</td>
                  <td>{r.fareClass}</td>
                  <td className="text-right tabular-nums">{vnd.format(r.serviceFee)}</td>
                  <td>{STATUS_LABEL[r.orderStatus] ?? r.orderStatus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="Phân trang" className="mt-4 flex items-center gap-3 text-sm">
          {page > 1 && <Link href={`/quan-tri/ve-xuat${filterQuery(f, { trang: page - 1 })}`} className="underline">← Trước</Link>}
          <span>Trang {page}/{pages}</span>
          {page < pages && <Link href={`/quan-tri/ve-xuat${filterQuery(f, { trang: page + 1 })}`} className="underline">Sau →</Link>}
        </nav>
      )}
    </>
  );
}
