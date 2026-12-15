import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { can, ROLE_LABEL, type Capability } from "@/lib/admin/roles";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { FLAG_INFO, FLAGS } from "@/lib/flags";
import { tripotaMode } from "@/lib/tripota";
import { getNumberSetting, SETTINGS } from "@/lib/settings";
import { logout, saveSettings, setFlag } from "./actions";
import { TodayPanel } from "./TodayPanel";

export const metadata: Metadata = { title: "Quản trị", robots: { index: false } };

export default function AdminPage(props: PageProps<"/quan-tri">) {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
      <h1 className="text-2xl font-semibold">Quản trị</h1>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <AdminPanel searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

/** Mục menu; mục có can chỉ hiện với vai trò có quyền đó (trang cũng tự chặn). */
const MENU: { href: string; label: string; can?: Capability }[] = [
  { href: "/quan-tri/so-lieu", label: "Số liệu", can: "finance" },
  { href: "/quan-tri/don-hang", label: "Đơn vé máy bay" },
  { href: "/quan-tri/ve-xuat", label: "Vé đã xuất", can: "finance" },
  { href: "/quan-tri/yeu-cau", label: "Đổi/hoàn vé" },
  { href: "/quan-tri/phi-dich-vu", label: "Phí dịch vụ", can: "finance" },
  { href: "/quan-tri/hoa-don", label: "Hóa đơn", can: "finance" },
  { href: "/quan-tri/doi-soat", label: "Đối soát", can: "finance" },
  { href: "/quan-tri/hop-thu", label: "Hộp thư", can: "system" },
  { href: "/quan-tri/du-lieu-mau", label: "Dữ liệu mẫu", can: "system" },
  { href: "/quan-tri/doanh-nghiep", label: "Doanh nghiệp", can: "system" },
  { href: "/quan-tri/mau-email", label: "Mẫu email", can: "system" },
  { href: "/quan-tri/tai-khoan", label: "Tài khoản" },
  { href: "/quan-tri/nhat-ky", label: "Nhật ký", can: "system" },
  { href: "/quan-tri/doi-mat-khau", label: "Đổi mật khẩu" },
];

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" });

async function AdminPanel({ searchParams }: { searchParams: PageProps<"/quan-tri">["searchParams"] }) {
  const admin = await requireAdmin();
  const denied = (await searchParams).quyen === "0";
  const system = can(admin, "system");
  const [rows, logs] = await Promise.all([
    db().featureFlag.findMany(),
    db().tripotaCallLog.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const settingValues = await Promise.all(
    (Object.keys(SETTINGS) as (keyof typeof SETTINGS)[]).map(async (name) => [name, await getNumberSetting(name)] as const),
  );

  return (
    <>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>
          {admin.email} ({ROLE_LABEL[admin.role].toLowerCase()}) · Tripota: {tripotaMode() === "live" ? "LIVE" : "dữ liệu mẫu"}
        </span>
        <form action={logout}>
          <button className="underline">Đăng xuất</button>
        </form>
      </div>
      <nav aria-label="Trang quản trị" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {MENU.filter((m) => !m.can || can(admin, m.can)).map((m) => (
          <Link key={m.href} href={m.href} className="whitespace-nowrap underline">{m.label}</Link>
        ))}
      </nav>

      {denied && (
        <p className="mt-3 rounded bg-amber-50 p-2 text-sm text-amber-800" role="status">
          Tài khoản {ROLE_LABEL[admin.role]} không mở được trang hoặc thao tác vừa rồi. Cần quyền khác thì nhờ tài khoản Chủ đổi ở trang Tài khoản.
        </p>
      )}
      <TodayPanel finance={can(admin, "finance")} />

      {system && (
      <>
      <h2 className="mt-8 font-semibold">Công tắc</h2>
      <ul className="mt-3 divide-y divide-black/10 rounded-lg border border-black/10">
        {Object.values(FLAGS).map((key) => {
          const row = byKey.get(key);
          const on = row?.enabled ?? false;
          const info = FLAG_INFO[key];
          const locked = info.ownerOnly && admin.role !== "owner";
          return (
            <li key={key} className="flex items-center justify-between gap-4 p-3">
              <div>
                <div className="font-medium">{info.label}</div>
                <div className="text-xs text-muted">
                  {key}
                  {row?.updatedBy && ` · ${on ? "bật" : "tắt"} bởi ${row.updatedBy} lúc ${fmt.format(row.updatedAt)}`}
                  {locked && " · chỉ tài khoản chủ được đổi"}
                </div>
              </div>
              <form action={setFlag}>
                <input type="hidden" name="key" value={key} />
                <input type="hidden" name="enabled" value={on ? "false" : "true"} />
                <button
                  disabled={locked}
                  aria-pressed={on}
                  className={`w-24 whitespace-nowrap rounded px-3 py-1 text-sm text-white disabled:opacity-50 ${on ? "bg-green-600" : "bg-gray-500"}`}
                >
                  {on ? "Đang bật" : "Đang tắt"}
                </button>
              </form>
            </li>
          );
        })}
      </ul>

      <h2 className="mt-8 font-semibold">Hạn mức tự xuất vé</h2>
      <form action={saveSettings} className="mt-3 flex flex-wrap items-end gap-3 text-sm">
        {settingValues.map(([name, value]) => (
            <label key={name}>
              {SETTINGS[name].label}
              <input
                name={SETTINGS[name].key}
                defaultValue={value}
                inputMode="numeric"
                disabled={admin.role !== "owner"}
                className="block w-48 rounded border border-black/15 px-2 py-1"
              />
            </label>
          ))}
        {admin.role === "owner" && <button className="rounded bg-brand px-3 py-1 text-white">Lưu</button>}
      </form>
      <p className="mt-1 text-xs text-muted">Vượt hạn mức thì đơn chờ chủ doanh nghiệp duyệt trong trang Đơn vé máy bay.</p>

      <h2 className="mt-8 font-semibold">20 lệnh gọi Tripota gần nhất</h2>
      {logs.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Chưa có lệnh nào.</p>
      ) : (
        <table className="mt-3 w-full text-left text-sm">
          <thead className="text-muted">
            <tr>
              <th className="py-1">Thời gian</th>
              <th>Lệnh</th>
              <th>Kết quả</th>
              <th>ms</th>
              <th>Lỗi</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} className="border-t border-black/10">
                <td className="py-1">{fmt.format(l.createdAt)}</td>
                <td>{l.command}</td>
                <td className={l.ok ? "text-green-700" : "text-red-700"}>{l.ok ? "OK" : "Lỗi"}</td>
                <td>{l.durationMs}</td>
                <td className="max-w-xs truncate" title={l.error ?? ""}>{l.error ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      </>
      )}
    </>
  );
}
