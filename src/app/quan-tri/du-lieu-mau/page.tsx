import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { vnd } from "@/components/flights/format";
import { requireAdmin } from "@/lib/auth";
import { STATUS_LABEL } from "@/lib/booking/orders";
import { SAMPLE_ATTRACTIONS, SAMPLE_CRUISES } from "@/lib/catalog/sample";
import { db } from "@/lib/db";
import { configuredProviders } from "@/lib/payments";
import { tripotaMode } from "@/lib/tripota";

export const metadata: Metadata = { title: "Dữ liệu mẫu", robots: { index: false } };

const SCENARIOS = [
  { email: "an+giucho-loi@vidu.vn", effect: "Hãng không giữ được chỗ (trang đơn báo giữ chỗ không thành công)" },
  { email: "an+hethan-som@vidu.vn", effect: "Chỗ chỉ giữ 40 phút: nút thanh toán ẩn sau 20 phút, đơn tự hết hạn sau khoảng 25 phút" },
  { email: "an+xuatve-loi@vidu.vn", effect: "Thanh toán xong, xuất vé thất bại (đối soát và cảnh báo báo đơn này)" },
  { email: "an+xuatve-chuaro@vidu.vn", effect: "Xuất vé không rõ kết quả; bấm Kiểm tra ở trang đơn hàng quản trị sẽ thấy đã xuất" },
];

/** Trang hướng dẫn và xem trước dữ liệu mẫu cho dev, UX, UI. Chỉ quản trị xem được. */
export default function SampleDataPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <p className="text-sm">
        <Link href="/quan-tri" className="underline">← Quản trị</Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold">Dữ liệu mẫu</h1>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <SampleData />
      </Suspense>
    </main>
  );
}

async function SampleData() {
  await requireAdmin({ can: "system" });
  const mode = tripotaMode();
  const gateways = configuredProviders();
  const demo = await db().flightOrder.findMany({
    where: { code: { startsWith: "TVNMAU" } },
    orderBy: { code: "asc" },
    select: { code: true, status: true, accessToken: true, totalAmount: true },
  });

  return (
    <>
      <section className="mt-4 rounded-lg border border-black/10 p-4 text-sm">
        <h2 className="font-semibold">Đang chạy</h2>
        <ul className="mt-2 list-inside list-disc">
          <li>Vé máy bay: {mode === "live" ? "Tripota LIVE" : "dữ liệu mẫu (TRIPOTA_MODE=mock hoặc chưa có khóa)"}</li>
          <li>Cổng thanh toán thật đã cấu hình: {gateways.length ? gateways.join(", ") : "chưa có"}. Đơn mẫu luôn có cổng thanh toán thử.</li>
          <li>Email: {process.env.RESEND_API_KEY ? "Resend" : "chỉ ghi lại"} · Cảnh báo: {process.env.TELEGRAM_BOT_TOKEN ? "Telegram" : "chỉ ghi lại"}. Xem tại <Link href="/quan-tri/hop-thu" className="underline">Hộp thư</Link>.</li>
        </ul>
      </section>

      <section className="mt-6 text-sm">
        <h2 className="font-semibold">Thử luồng đặt vé máy bay</h2>
        <p className="mt-1">
          Bật công tắc “Mở tìm chuyến bay” và “Giữ chỗ Tripota” ở trang Quản trị, rồi đặt tại <Link href="/ve-may-bay" className="underline">/ve-may-bay</Link>.
          Chặng nhiều chuyến: HAN–SGN, SGN–DAD, HAN–PQC. Quốc tế (có nối chuyến, cần hộ chiếu): SGN–ICN, HAN–BKK, SGN–NRT.
          Lựa chọn thứ hai trong danh sách mỗi hệ sẽ đổi giá khi kiểm tra lại. Đơn mẫu tự xuất vé mẫu ngay sau khi thanh toán thử, không cần công tắc xuất vé.
        </p>
        <p className="mt-2">Thử các tình huống lỗi bằng cách nhập email người liên hệ có chứa:</p>
        <table className="mt-2 w-full text-left">
          <thead className="text-muted"><tr><th className="py-1">Email ví dụ</th><th>Kết quả</th></tr></thead>
          <tbody>
            {SCENARIOS.map((s) => (
              <tr key={s.email} className="border-t border-black/10"><td className="py-1 font-mono">{s.email}</td><td>{s.effect}</td></tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="mt-6 text-sm">
        <h2 className="font-semibold">Đơn mẫu đủ trạng thái</h2>
        {demo.length === 0 ? (
          <p className="mt-1 text-muted">
            Chưa có. Chạy lệnh <code>seed-demo</code> (xem README, mục Dữ liệu mẫu) để tạo 12 đơn mẫu.
          </p>
        ) : (
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {demo.map((o) => (
              <li key={o.code}>
                {o.accessToken ? (
                  <Link href={`/ve-may-bay/don/${o.code}?t=${encodeURIComponent(o.accessToken)}`} className="font-mono underline" target="_blank">
                    {o.code}
                  </Link>
                ) : (
                  <span className="font-mono">{o.code}</span>
                )}{" "}
                · {STATUS_LABEL[o.status] ?? o.status} · {vnd.format(o.totalAmount)}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2 className="font-semibold">Du thuyền (xem trước, chưa mở cho khách)</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {SAMPLE_CRUISES.map((c) => (
            <article key={c.slug} className="rounded-lg border border-black/10 p-3 text-sm">
              <div className="font-medium">{c.name} · {c.area}</div>
              <div className="text-muted">{c.duration} · {c.stars} sao · {c.rating}/10 ({c.reviews} đánh giá) · {c.source === "api" ? "API" : "nhập tay"}</div>
              <div className="mt-1">{c.highlights.join(" · ")}</div>
              <ul className="mt-1">
                {c.cabins.map((cb) => (
                  <li key={cb.name}>
                    {cb.name}: {vnd.format(cb.priceAdult)}/người lớn {cb.left === 0 ? "· hết chỗ" : cb.left <= 2 ? `· còn ${cb.left}` : ""}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <h2 className="font-semibold">Vé tham quan (xem trước, chưa mở cho khách)</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {SAMPLE_ATTRACTIONS.map((a) => (
            <article key={a.slug} className="rounded-lg border border-black/10 p-3 text-sm">
              <div className="font-medium">{a.name} · {a.city}</div>
              <div className="text-muted">{a.category} · {a.openHours} · {a.rating}/10 ({a.reviews} đánh giá)</div>
              <ul className="mt-1">
                {a.tickets.map((t) => (
                  <li key={t.name}>{t.name}: {vnd.format(t.priceAdult)} / trẻ em {vnd.format(t.priceChild)}</li>
                ))}
              </ul>
              <div className="mt-1 text-muted">{a.needsDate ? "Chọn ngày" : "Vé mở"} · {a.cancelPolicy}</div>
            </article>
          ))}
        </div>
      </section>
      <p className="mt-6 text-xs text-muted">Dữ liệu du thuyền và tham quan ở src/lib/catalog/sample.ts. Tên sản phẩm là tên giả, giá minh họa.</p>
    </>
  );
}
