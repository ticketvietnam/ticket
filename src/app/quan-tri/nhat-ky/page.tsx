import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { AUDIT_LABEL, AUDIT_PAGE, listAudit } from "@/lib/ops/audit";

export const metadata: Metadata = { title: "Nhật ký thao tác", robots: { index: false } };

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" });
const box = "rounded border border-black/15 px-2 py-1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function AuditPage(props: PageProps<"/quan-tri/nhat-ky">) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <p className="text-sm">
        <Link href="/quan-tri" className="underline">← Quản trị</Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold">Nhật ký thao tác</h1>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <Log searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;

async function Log({ searchParams }: { searchParams: PageProps<"/quan-tri/nhat-ky">["searchParams"] }) {
  await requireAdmin({ can: "system" });
  const sp = await searchParams;
  const action = one(sp.action);
  const actor = one(sp.actor);
  const target = one(sp.target);
  const beforeRaw = one(sp.before);
  const before = beforeRaw && !Number.isNaN(Date.parse(beforeRaw)) ? new Date(beforeRaw) : undefined;
  const rows = await listAudit({ action: action && AUDIT_LABEL[action] ? action : undefined, actor, target, before });

  // Đổi id đơn/yêu cầu thành mã đơn dễ đọc.
  const ids = [...new Set(rows.map((r) => r.target).filter((t): t is string => !!t && UUID.test(t)))];
  const [orders, requests] = ids.length
    ? await Promise.all([
        db().flightOrder.findMany({ where: { id: { in: ids } }, select: { id: true, code: true } }),
        db().serviceRequest.findMany({ where: { id: { in: ids } }, select: { id: true, order: { select: { code: true } } } }),
      ])
    : [[], []];
  const codes = new Map<string, string>([
    ...orders.map((o) => [o.id, o.code] as [string, string]),
    ...requests.map((r) => [r.id, `yêu cầu của ${r.order.code}`] as [string, string]),
  ]);

  const params = (extra: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ action, actor, target, ...extra })) if (v) q.set(k, v);
    return `/quan-tri/nhat-ky?${q}`;
  };

  return (
    <>
      <form className="mt-4 flex flex-wrap items-end gap-2 text-sm">
        <label>
          Thao tác
          <select name="action" defaultValue={action ?? ""} className={`block ${box}`}>
            <option value="">Tất cả</option>
            {Object.entries(AUDIT_LABEL).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Người làm
          <input name="actor" defaultValue={actor ?? ""} placeholder="email" className={`block w-56 ${box}`} />
        </label>
        <label>
          Đối tượng
          <input name="target" defaultValue={target ?? ""} placeholder="id, khóa, email" className={`block w-56 ${box}`} />
        </label>
        <button className="rounded bg-brand px-3 py-1.5 text-white">Lọc</button>
        {(action || actor || target) && <Link href="/quan-tri/nhat-ky" className="underline">Bỏ lọc</Link>}
      </form>

      {rows.length === 0 ? (
        <p className="mt-6 text-sm text-muted">Không có dòng nào.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="py-1">Thời gian</th>
                <th>Người làm</th>
                <th>Thao tác</th>
                <th>Đối tượng</th>
                <th>Chi tiết</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-black/10 align-top">
                  <td className="whitespace-nowrap py-1">{fmt.format(r.createdAt)}</td>
                  <td>{r.actor}</td>
                  <td className={r.action === "auth.login_failed" ? "text-red-700" : ""}>{AUDIT_LABEL[r.action] ?? r.action}</td>
                  <td>{r.target ? codes.get(r.target) ?? r.target : ""}</td>
                  <td className="max-w-sm break-words font-mono text-xs">{r.detail ? JSON.stringify(r.detail) : ""}</td>
                  <td className="text-xs text-muted">{r.ip ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length === AUDIT_PAGE && (
        <p className="mt-4 text-sm">
          <Link href={params({ before: rows[rows.length - 1].createdAt.toISOString() })} className="underline">
            Cũ hơn →
          </Link>
        </p>
      )}
    </>
  );
}
