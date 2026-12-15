import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BarChart } from "@/components/admin/BarChart";
import { vnd as vndFmt } from "@/components/flights/format";
import { requireAdmin } from "@/lib/auth";
import { STATUS_LABEL } from "@/lib/booking/orders";
import { airlineName } from "@/lib/flights/airlines";
import { PAX_LABEL } from "@/lib/admin/ticket-rows";
import { loadAngles, SCOPE_LABEL, TRIP_LABEL, type Money, type OrderAngle } from "@/lib/ops/angles";
import { loadDashboard, parseRange, rate, RANGES, type StatsRange } from "@/lib/ops/stats";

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

const ANGLES = [
  ["", "Tổng quan"],
  ["tim", "Tìm kiếm"],
  ["giu", "Giữ chỗ"],
  ["xuat", "Xuất vé"],
] as const;
type Angle = (typeof ANGLES)[number][0];

function statsLink(r: StatsRange, internal: boolean, angle: Angle) {
  const q = new URLSearchParams();
  if (r.preset) q.set("d", String(r.preset));
  else {
    q.set("tu", r.from);
    q.set("den", r.to);
  }
  if (internal) q.set("noibo", "1");
  if (angle) q.set("goc", angle);
  return `/quan-tri/so-lieu?${q}`;
}

async function Stats({ searchParams }: { searchParams: PageProps<"/quan-tri/so-lieu">["searchParams"] }) {
  await requireAdmin({ can: "finance" });
  const sp = await searchParams;
  const range = parseRange(sp);
  const internal = sp.noibo === "1";
  const goc = (Array.isArray(sp.goc) ? sp.goc[0] : sp.goc) ?? "";
  const angle: Angle = ANGLES.some(([k]) => k === goc) ? (goc as Angle) : "";
  const fmtDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        {RANGES.map((r) => (
          <Link
            key={r}
            href={statsLink({ ...range, preset: r }, internal, angle)}
            aria-current={r === range.preset ? "page" : undefined}
            className={`rounded-full border px-3 py-1 ${r === range.preset ? "border-brand bg-brand text-white" : "border-black/15 hover:border-brand"}`}
          >
            {r} ngày
          </Link>
        ))}
        <form action="/quan-tri/so-lieu" className="flex flex-wrap items-center gap-1">
          <label className="sr-only" htmlFor="tu">Từ ngày</label>
          <input id="tu" type="date" name="tu" defaultValue={range.from} className="rounded border border-black/15 px-2 py-1" />
          <span>–</span>
          <label className="sr-only" htmlFor="den">Đến ngày</label>
          <input id="den" type="date" name="den" defaultValue={range.to} className="rounded border border-black/15 px-2 py-1" />
          {internal && <input type="hidden" name="noibo" value="1" />}
          {angle && <input type="hidden" name="goc" value={angle} />}
          <button className="rounded border border-black/15 px-3 py-1 hover:border-brand">Xem</button>
        </form>
        <Link href={statsLink(range, !internal, angle)} className="ml-auto text-muted underline">
          {internal ? "Bỏ đơn nội bộ/thử" : "Tính cả đơn nội bộ/thử"}
        </Link>
      </div>
      <p className="mt-1 text-xs text-muted">
        Từ {fmtDay(range.from)} đến hết {fmtDay(range.to)} ({range.days} ngày), giờ Việt Nam. Chọn tay tối đa 366 ngày.
      </p>
      <nav className="mt-4 flex gap-1 border-b border-black/10 text-sm" aria-label="Góc số liệu">
        {ANGLES.map(([k, label]) => (
          <Link
            key={k}
            href={statsLink(range, internal, k)}
            aria-current={k === angle ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 ${k === angle ? "border-brand font-semibold" : "border-transparent text-muted hover:text-black"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {angle === "" ? <Overview range={range} internal={internal} /> : <AngleView range={range} internal={internal} angle={angle} />}
    </>
  );
}

async function Overview({ range, internal }: { range: StatsRange; internal: boolean }) {
  const s = await loadDashboard(range, internal);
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
      <p className="mt-3 text-xs text-muted">Thực thu = tiền đã thu trong kỳ trừ tiền đã hoàn trong kỳ.</p>

      <Tiles tiles={tiles} />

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

async function AngleView({ range, internal, angle }: { range: StatsRange; internal: boolean; angle: Exclude<Angle, ""> }) {
  const a = await loadAngles(range, internal);
  if (angle === "tim") {
    const s = a.search;
    const tiles: [string, string, string?][] = [
      ["Lượt tìm", num(s.total)],
      ["Có kết quả", num(s.found), rate(s.found, s.total)],
      ["Khứ hồi", num(s.roundTrip), `${rate(s.roundTrip, s.total)} lượt tìm`],
      ["Nội địa", num(s.domestic), `quốc tế ${num(s.total - s.domestic)}`],
      ["Khách mỗi lượt tìm", s.total && s.pax ? (s.pax / s.total).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) : "–"],
    ];
    return (
      <>
        <Tiles tiles={tiles} />
        <p className="mt-2 text-xs text-muted">Khứ hồi và số khách bắt đầu được đếm từ bản cập nhật này; lượt tìm trước đó tính là một chiều.</p>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section>
            <h2 className="font-semibold">Tuyến được tìm nhiều</h2>
            <RouteTable rows={s.routes.map((r) => [r.key, num(r.count), rate(r.count, s.total)])} head={["Tuyến", "Lượt tìm", "Tỷ lệ"]} />
          </section>
          <section>
            <h2 className="font-semibold">Sân bay được tìm nhiều (đi hoặc đến)</h2>
            <RouteTable rows={s.airports.map((r) => [r.key, num(r.count)])} head={["Sân bay", "Lượt tìm"]} />
          </section>
        </div>
      </>
    );
  }
  const o = angle === "giu" ? a.hold : a.issue;
  return <OrderAngleView o={o} issued={angle === "xuat"} />;
}

function OrderAngleView({ o, issued }: { o: OrderAngle; issued: boolean }) {
  const unit = issued ? "Vé" : "Khách";
  const tiles: [string, string, string?][] = issued
    ? [
        ["Đơn đã xuất", num(o.orders)],
        ["Số vé", num(o.tickets)],
        ["Doanh số (giá bán)", vnd(o.sale)],
        ["Giá nhập", vnd(o.net)],
        ["Lãi gộp (phí dịch vụ)", vnd(o.fee), o.sale ? `${rate(o.fee, o.sale)} doanh số` : undefined],
      ]
    : [
        ["Đơn giữ chỗ", num(o.orders)],
        ["Số khách", num(o.tickets)],
        ["Giá trị giữ chỗ", vnd(o.sale)],
        ["Đã xuất vé", num(o.statuses.find((s) => s.key === "ISSUED")?.count ?? 0), rate(o.statuses.find((s) => s.key === "ISSUED")?.count ?? 0, o.orders)],
        ["Hủy / hết hạn", num(o.statuses.filter((s) => s.key === "CANCELLED" || s.key === "EXPIRED").reduce((n, s) => n + s.count, 0))],
      ];
  const money = (rows: Money[], label: (k: string) => string) =>
    rows.map((r) => [label(r.key), num(r.orders), num(r.tickets), vnd(r.sale), ...(issued ? [vnd(r.fee)] : [])]);
  const head = (first: string) => [first, "Đơn", unit, issued ? "Doanh số" : "Giá trị", ...(issued ? ["Lãi gộp"] : [])];
  return (
    <>
      <Tiles tiles={tiles} />
      <p className="mt-2 text-xs text-muted">
        {issued
          ? "Đơn có ngày xuất vé trong kỳ (gồm đơn đã hoàn tiền sau khi xuất). Đơn cũ trước khi có phí dịch vụ: giá nhập = giá bán."
          : "Đơn tạo trong kỳ, kể cả giữ chỗ không thành công. Số khách theo danh sách hành khách của đơn."}
      </p>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {!issued && (
          <section>
            <h2 className="font-semibold">Trạng thái đơn</h2>
            <RouteTable rows={o.statuses.map((r) => [STATUS_LABEL[r.key] ?? r.key, num(r.count), rate(r.count, o.orders)])} head={["Trạng thái", "Đơn", "Tỷ lệ"]} />
          </section>
        )}
        <section>
          <h2 className="font-semibold">Theo hãng</h2>
          <RouteTable rows={money(o.airlines, (k) => (k === "?" ? "Không rõ" : `${airlineName(k)} (${k})`))} head={head("Hãng")} />
        </section>
        <section>
          <h2 className="font-semibold">Loại hành trình</h2>
          <RouteTable rows={money(o.tripTypes, (k) => TRIP_LABEL[k] ?? k)} head={head("Loại")} />
        </section>
        <section>
          <h2 className="font-semibold">Nội địa / quốc tế</h2>
          <RouteTable rows={money(o.scopes, (k) => SCOPE_LABEL[k] ?? k)} head={head("Phạm vi")} />
        </section>
        <section>
          <h2 className="font-semibold">Tuyến nhiều nhất (chiều đi)</h2>
          <RouteTable rows={money(o.routes, (k) => k)} head={head("Tuyến")} />
        </section>
        <section>
          <h2 className="font-semibold">Sân bay (đi hoặc đến)</h2>
          <RouteTable rows={o.airports.map((r) => [r.key, num(r.count)])} head={["Sân bay", "Lượt chặng"]} />
        </section>
        <section>
          <h2 className="font-semibold">Loại khách</h2>
          <RouteTable rows={o.paxTypes.map((r) => [PAX_LABEL[r.key] ?? r.key, num(r.count), rate(r.count, o.tickets)])} head={["Loại", unit, "Tỷ lệ"]} />
        </section>
      </div>
    </>
  );
}

function Tiles({ tiles }: { tiles: [string, string, string?][] }) {
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {tiles.map(([label, value, note]) => (
        <div key={label} className="rounded-lg border border-black/10 p-4">
          <div className="text-sm text-muted">{label}</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
          {note && <div className="mt-1 text-xs text-muted">{note}</div>}
        </div>
      ))}
    </div>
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
