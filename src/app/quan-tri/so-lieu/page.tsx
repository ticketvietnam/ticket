import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BarChart } from "@/components/admin/BarChart";
import { vnd as vndFmt } from "@/components/flights/format";
import { requireAdmin } from "@/lib/auth";
import { STATUS_LABEL } from "@/lib/booking/orders";
import { loadDashboard, rate, RANGES, type RangeDays } from "@/lib/ops/stats";

export const metadata: Metadata = { title: "Số liệu kinh doanh", robots: { index: false } };

const PROVIDER: Record<string, string> = { vnpay: "VNPay", payos: "payOS (VietQR)", manual: "Chuyển khoản tay", mock: "Thanh toán thử" };
const num = (n: number) => n.toLocaleString("vi-VN");
const vnd = (n: number) => vndFmt.format(n);
const short = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

export default function StatsPage(props: PageProps<"/quan-tri/so-lieu">) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <p className="text-sm">
        <Link href="/quan-tri" className="underline">← Quản trị</Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold">Số liệu kinh doanh</h1>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <Stats searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function Stats({ searchParams }: { searchParams: PageProps<"/quan-tri/so-lieu">["searchParams"] }) {
  await requireAdmin();
  const sp = await searchParams;
  const d = Number(Array.isArray(sp.d) ? sp.d[0] : sp.d);
  const days: RangeDays = (RANGES as readonly number[]).includes(d) ? (d as RangeDays) : 30;
  const internal = sp.noibo === "1";
  const s = await loadDashboard(days, internal);
  const link = (q: { d?: number; noibo?: boolean }) =>
    `/quan-tri/so-lieu?d=${q.d ?? days}${(q.noibo ?? internal) ? "&noibo=1" : ""}`;

  const tiles: [string, string, string?][] = [
    ["Thực thu", vnd(s.revenue - s.refunded), s.refunded ? `đã thu ${vnd(s.revenue)}, hoàn ${vnd(s.refunded)}` : undefined],
    ["Phí dịch vụ (lãi gộp)", vnd(s.serviceFee), s.revenue ? `${rate(s.serviceFee, s.revenue)} tiền thu` : undefined],
    ["Đơn đã thanh toán", num(s.paidOrders), `trên ${num(s.orders)} đơn giữ chỗ`],
    ["Giá trị đơn trung bình", s.paidOrders ? vnd(s.avgOrder) : "–"],
    ["Lượt tìm chuyến", num(s.searches), `${rate(s.orders, s.searches)} thành giữ chỗ`],
  ];
  const funnel: [string, number, number | null][] = [
    ["Lượt tìm", s.searches, null],
    ["Tìm có kết quả", s.searchesFound, s.searches],
    ["Giữ chỗ (đơn mới)", s.orders, s.searchesFound],
    ["Thanh toán", s.paidOrders, s.orders],
    ["Xuất vé", s.issued, s.paidOrders],
  ];

  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        {RANGES.map((r) => (
          <Link
            key={r}
            href={link({ d: r })}
            aria-current={r === days ? "page" : undefined}
            className={`rounded-full border px-3 py-1 ${r === days ? "border-brand bg-brand text-white" : "border-black/15 hover:border-brand"}`}
          >
            {r} ngày
          </Link>
        ))}
        <Link href={link({ noibo: !internal })} className="ml-auto text-muted underline">
          {internal ? "Bỏ đơn nội bộ/thử" : "Tính cả đơn nội bộ/thử"}
        </Link>
      </div>
      <p className="mt-1 text-xs text-muted">
        Từ {s.since.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} đến nay, giờ Việt Nam. Thực thu = tiền đã thu trong kỳ trừ tiền đã
        hoàn trong kỳ.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map(([label, value, note]) => (
          <div key={label} className="rounded-lg border border-black/10 p-4">
            <div className="text-sm text-muted">{label}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
            {note && <div className="mt-1 text-xs text-muted">{note}</div>}
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <BarChart title="Tiền thu theo ngày" points={s.series.map((p) => ({ label: short(p.day), value: p.revenue }))} format={vnd} />
        <BarChart title="Đơn giữ chỗ mới theo ngày" points={s.series.map((p) => ({ label: short(p.day), value: p.orders }))} format={num} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="font-semibold">Phễu chuyển đổi</h2>
          <table className="mt-2 w-full text-sm">
            <thead className="text-left text-muted">
              <tr>
                <th className="py-1">Bước</th>
                <th className="text-right">Số lượng</th>
                <th className="text-right">So với bước trước</th>
              </tr>
            </thead>
            <tbody>
              {funnel.map(([label, n, prev]) => (
                <tr key={label} className="border-t border-black/10">
                  <td className="py-1">{label}</td>
                  <td className="text-right tabular-nums">{num(n)}</td>
                  <td className="text-right tabular-nums">{prev === null ? "" : rate(n, prev)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {s.searches === 0 && s.orders > 0 && (
            <p className="mt-1 text-xs text-muted">Lượt tìm bắt đầu được đếm từ bản cập nhật này nên kỳ đầu có thể thấp hơn thực tế.</p>
          )}
        </section>

        <section>
          <h2 className="font-semibold">Đơn theo trạng thái</h2>
          {s.statuses.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Chưa có đơn trong kỳ.</p>
          ) : (
            <table className="mt-2 w-full text-sm">
              <tbody>
                {s.statuses.map((r) => (
                  <tr key={r.status} className="border-t border-black/10">
                    <td className="py-1">
                      {STATUS_LABEL[r.status] ?? r.status}
                    </td>
                    <td className="text-right tabular-nums">{num(r.count)}</td>
                    <td className="w-16 text-right text-muted tabular-nums">{rate(r.count, s.orders)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section>
          <h2 className="font-semibold">Tuyến có nhiều đơn</h2>
          <RouteTable rows={s.topRoutes.map((r) => [r.route, num(r.orders), r.revenue ? vnd(r.revenue) : "–"])} head={["Tuyến", "Đơn", "Đã thu"]} />
        </section>

        <section>
          <h2 className="font-semibold">Tuyến được tìm nhiều</h2>
          <RouteTable rows={s.topSearched.map((r) => [r.route, num(r.count)])} head={["Tuyến", "Lượt tìm"]} />
        </section>

        <section>
          <h2 className="font-semibold">Kênh thanh toán</h2>
          <RouteTable
            rows={s.providers.map((p) => [PROVIDER[p.provider] ?? p.provider, num(p.count), vnd(p.amount)])}
            head={["Kênh", "Giao dịch", "Số tiền"]}
          />
        </section>
      </div>
    </>
  );
}

function RouteTable({ rows, head }: { rows: string[][]; head: string[] }) {
  if (rows.length === 0) return <p className="mt-2 text-sm text-muted">Chưa có dữ liệu trong kỳ.</p>;
  return (
    <table className="mt-2 w-full text-sm">
      <thead className="text-muted">
        <tr>
          {head.map((h, i) => (
            <th key={h} className={`py-1 ${i ? "text-right" : "text-left"}`}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r[0]} className="border-t border-black/10">
            {r.map((c, i) => (
              <td key={i} className={`py-1 ${i ? "text-right tabular-nums" : ""}`}>{c}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
