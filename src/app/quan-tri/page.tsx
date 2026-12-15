import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { FLAG_INFO, FLAGS } from "@/lib/flags";
import { tripotaMode } from "@/lib/tripota";
import { getNumberSetting, SETTINGS } from "@/lib/settings";
import { logout, saveSettings, setFlag } from "./actions";
import { TodayPanel } from "./TodayPanel";

export const metadata: Metadata = { title: "Quản trị", robots: { index: false } };

export default function AdminPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
      <h1 className="text-2xl font-semibold">Quản trị</h1>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <AdminPanel />
      </Suspense>
    </main>
  );
}

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" });

async function AdminPanel() {
  const admin = await requireAdmin();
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
      <div className="mt-2 flex items-center justify-between text-sm text-muted">
        <span>
          {admin.email} ({admin.role === "owner" ? "chủ" : "quản trị"}) · Tripota: {tripotaMode() === "live" ? "LIVE" : "dữ liệu mẫu"}
        </span>
        <Link href="/quan-tri/so-lieu" className="ml-auto mr-4 underline">Số liệu</Link>
        <Link href="/quan-tri/don-hang" className="mr-4 underline">Đơn vé máy bay</Link>
        <Link href="/quan-tri/ve-xuat" className="mr-4 underline">Vé đã xuất</Link>
        <Link href="/quan-tri/yeu-cau" className="mr-4 underline">Đổi/hoàn vé</Link>
        <Link href="/quan-tri/phi-dich-vu" className="mr-4 underline">Phí dịch vụ</Link>
        <Link href="/quan-tri/hoa-don" className="mr-4 underline">Hóa đơn</Link>
        <Link href="/quan-tri/doi-soat" className="mr-4 underline">Đối soát</Link>
        <Link href="/quan-tri/hop-thu" className="mr-4 underline">Hộp thư</Link>
        <Link href="/quan-tri/du-lieu-mau" className="mr-4 underline">Dữ liệu mẫu</Link>
        <Link href="/quan-tri/doanh-nghiep" className="mr-4 underline">Doanh nghiệp</Link>
        <Link href="/quan-tri/mau-email" className="mr-4 underline">Mẫu email</Link>
        <Link href="/quan-tri/tai-khoan" className="mr-4 underline">Tài khoản</Link>
        <Link href="/quan-tri/nhat-ky" className="mr-4 underline">Nhật ký</Link>
        <Link href="/quan-tri/doi-mat-khau" className="mr-4 underline">Đổi mật khẩu</Link>
        <form action={logout}>
          <button className="underline">Đăng xuất</button>
        </form>
      </div>

      <TodayPanel />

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
  );
}
