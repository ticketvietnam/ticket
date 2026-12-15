import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { vnd } from "@/components/flights/format";
import { requireAdmin } from "@/lib/auth";
import { PROVIDER_LABEL } from "@/lib/payments";
import { ANOMALY_LABEL, dayRangeVN, loadAnomalies, paymentsOfDay, summarize, todayVN } from "@/lib/ops/reconcile";

export const metadata: Metadata = { title: "Đối soát", robots: { index: false } };

const fmt = new Intl.DateTimeFormat("vi-VN", { timeStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" });

export default function ReconcilePage(props: PageProps<"/quan-tri/doi-soat">) {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
      <p className="text-sm">
        <Link href="/quan-tri" className="underline">← Quản trị</Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold">Đối soát</h1>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <Reconcile searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

function label(provider: string): string {
  return (PROVIDER_LABEL as Record<string, string>)[provider] ?? provider;
}

async function Reconcile({ searchParams }: { searchParams: PageProps<"/quan-tri/doi-soat">["searchParams"] }) {
  await requireAdmin({ can: "finance" });
  const sp = await searchParams;
  let day = typeof sp.d === "string" ? sp.d : todayVN();
  try {
    dayRangeVN(day);
  } catch {
    day = todayVN();
  }
  const [rows, anomalies] = await Promise.all([paymentsOfDay(day), loadAnomalies()]);
  const sums = summarize(rows);
  const total = sums.reduce((a, s) => a + s.total, 0);

  return (
    <>
      <section className="mt-6">
        <h2 className="text-lg font-semibold">Đơn cần xử lý</h2>
        {anomalies.length === 0 ? (
          <p className="mt-2 text-sm text-green-700">Không có đơn bất thường.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {anomalies.map((a) => (
              <li key={`${a.orderId}:${a.type}`}>
                <span className="font-mono">{a.code}</span> · <span className="text-red-700">{ANOMALY_LABEL[a.type]}</span>
                {a.detail && <span className="text-muted"> · {a.detail}</span>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted">Xử lý tại <Link href="/quan-tri/don-hang" className="underline">danh sách đơn</Link>. Worker báo Telegram mỗi đơn một lần.</p>
      </section>

      <section className="mt-8">
        <form className="flex items-end gap-2 text-sm">
          <label>
            <span className="block text-muted">Ngày (giờ VN)</span>
            <input type="date" name="d" defaultValue={day} className="rounded border border-black/15 px-2 py-1" />
          </label>
          <button className="rounded border border-black/15 px-3 py-1">Xem</button>
          <a href={`/quan-tri/doi-soat/csv?d=${day}`} className="ml-auto underline">Tải CSV</a>
        </form>

        <table className="mt-4 w-full max-w-md text-left text-sm">
          <thead className="text-muted">
            <tr><th className="py-1">Cổng</th><th>Số giao dịch</th><th>Tổng tiền</th></tr>
          </thead>
          <tbody>
            {sums.map((s) => (
              <tr key={s.provider} className="border-t border-black/10">
                <td className="py-1">{label(s.provider)}</td><td>{s.count}</td><td>{vnd.format(s.total)}</td>
              </tr>
            ))}
            <tr className="border-t border-black/30 font-semibold">
              <td className="py-1">Cộng</td><td>{rows.length}</td><td>{vnd.format(total)}</td>
            </tr>
          </tbody>
        </table>

        {rows.length > 0 && (
          <table className="mt-6 w-full text-left text-sm">
            <thead className="text-muted">
              <tr><th className="py-1">Giờ</th><th>Cổng</th><th>Mã GD cổng</th><th>Số tiền</th><th>Đơn</th><th>Trạng thái đơn</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.seq} className="border-t border-black/10">
                  <td className="py-1">{fmt.format(r.paidAt)}</td>
                  <td>{label(r.provider)}</td>
                  <td className="font-mono text-xs">{r.providerTxnId ?? `#${r.seq}`}</td>
                  <td>{vnd.format(r.amount)}</td>
                  <td className="font-mono">{r.orderCode}{r.isInternal ? " · nội bộ" : ""}</td>
                  <td>{r.orderStatus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
