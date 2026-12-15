import Link from "next/link";
import { KIND_LABEL } from "@/lib/booking/aftersales";
import { STATUS_LABEL } from "@/lib/booking/orders";
import { ANOMALY_LABEL } from "@/lib/ops/reconcile";
import { loadToday, TODAY_LIST, type TodayOrder } from "@/lib/ops/today";

const time = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });
const at = (v: Date | string | null) =>
  v == null ? "" : typeof v === "string" ? `${v.slice(11, 16)} ${v.slice(8, 10)}/${v.slice(5, 7)}` : time.format(v);

/** Việc cần xử lý hôm nay: đầu trang quản trị. */
export async function TodayPanel({ finance }: { finance: boolean }) {
  const t = await loadToday();
  const total = t.holdsExpiring.length + t.paidNotIssued.length + t.requests.length + (finance ? t.anomalies.length : 0);
  return (
    <section aria-labelledby="today" className="mt-6">
      <h2 id="today" className="font-semibold">
        Việc cần xử lý hôm nay {total === 0 && <span className="text-sm font-normal text-green-700">· không có việc tồn</span>}
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Card title="Đã nhận tiền, chưa có vé" tone={t.paidNotIssued.length ? "bad" : "ok"} count={t.paidNotIssued.length}
          more={{ href: "/quan-tri/don-hang?tatca=1&tt=PAID", label: "Xem đơn" }}>
          <Orders rows={t.paidNotIssued} note={(o) => STATUS_LABEL[o.status] ?? o.status} />
        </Card>
        <Card title="Yêu cầu đổi/hoàn chờ xử lý" tone={t.requests.length ? "warn" : "ok"} count={t.requests.length}
          more={{ href: "/quan-tri/yeu-cau", label: "Mở trang yêu cầu" }}>
          <ul className="text-sm">
            {t.requests.slice(0, TODAY_LIST).map((r) => (
              <li key={r.id} className="flex justify-between gap-2 border-t border-black/5 py-1">
                <Link href={`/quan-tri/don-hang/${r.orderCode}`} className="font-mono underline">{r.orderCode}</Link>
                <span className="text-muted">{KIND_LABEL[r.kind] ?? r.kind} · {r.status === "OPEN" ? "chờ báo phí" : "khách đã đồng ý"} · {at(r.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title={`Giữ chỗ sắp hết hạn (6 giờ tới)`} tone={t.holdsExpiring.length ? "warn" : "ok"} count={t.holdsExpiring.length}
          more={{ href: "/quan-tri/don-hang?tatca=1&tt=HELD", label: "Xem đơn đang giữ" }}>
          <Orders rows={t.holdsExpiring} note={(o) => `hết hạn ${at(o.at)}`} />
        </Card>
        <Card title="Chuyến bay trong 48 giờ tới" tone="info" count={t.departing.length}>
          <Orders rows={t.departing} note={(o) => `bay ${at(o.at)}`} />
        </Card>
        {finance && (
        <Card title="Bất thường về tiền" tone={t.anomalies.length ? "bad" : "ok"} count={t.anomalies.length}
          more={{ href: "/quan-tri/doi-soat", label: "Mở đối soát" }}>
          <ul className="text-sm">
            {t.anomalies.slice(0, TODAY_LIST).map((a) => (
              <li key={`${a.type}-${a.orderId}`} className="flex justify-between gap-2 border-t border-black/5 py-1">
                <Link href={`/quan-tri/don-hang/${a.code}`} className="font-mono underline">{a.code}</Link>
                <span className="text-muted">{ANOMALY_LABEL[a.type]}</span>
              </li>
            ))}
          </ul>
        </Card>
        )}
        <Card title="Hạn mức tự xuất vé hôm nay" tone={!t.issue.flagOn ? "warn" : t.issue.remaining ? "ok" : "warn"}
          count={t.issue.remaining} unit={`/ ${t.issue.dailyLimit} còn lại`}>
          <p className="text-sm text-muted">
            {t.issue.flagOn ? `Đã tự xuất ${t.issue.issuedToday} đơn hôm nay (không tính đơn chủ duyệt tay, dữ liệu mẫu).` : "Công tắc xuất vé đang tắt: đơn đã trả tiền sẽ chờ."}
          </p>
        </Card>
      </div>
    </section>
  );
}

const TONE = { ok: "border-black/10", info: "border-black/10", warn: "border-amber-400 bg-amber-50", bad: "border-red-400 bg-red-50" };

function Card(props: { title: string; count: number; unit?: string; tone: keyof typeof TONE; more?: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <div className={`rounded-lg border p-3 ${TONE[props.tone]}`} data-testid="today-card">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium">{props.title}</h3>
        <span className="text-xl font-semibold tabular-nums">
          {props.count}
          {props.unit && <span className="ml-1 text-xs font-normal text-muted">{props.unit}</span>}
        </span>
      </div>
      {props.unit || props.count > 0 ? <div className="mt-1">{props.children}</div> : <p className="mt-1 text-xs text-muted">Không có.</p>}
      {props.more && props.count > TODAY_LIST && (
        <Link href={props.more.href} className="mt-1 inline-block text-xs underline">
          {props.more.label} (còn {props.count - TODAY_LIST})
        </Link>
      )}
    </div>
  );
}

function Orders({ rows, note }: { rows: TodayOrder[]; note: (o: TodayOrder) => string }) {
  return (
    <ul className="text-sm">
      {rows.slice(0, TODAY_LIST).map((o) => (
        <li key={o.code} className="flex justify-between gap-2 border-t border-black/5 py-1">
          <span>
            <Link href={`/quan-tri/don-hang/${o.code}`} className="font-mono underline">{o.code}</Link>{" "}
            <span className="text-muted">{o.contactName} · {o.route}</span>
          </span>
          <span className="whitespace-nowrap text-muted">{note(o)}</span>
        </li>
      ))}
    </ul>
  );
}
