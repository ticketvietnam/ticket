import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/ActionForm";
import { requireAdmin } from "@/lib/auth";
import { ROLE_HINT, ROLE_LABEL, ROLES, toRole } from "@/lib/admin/roles";
import { db } from "@/lib/db";
import { createAccountAction, resetPasswordAction, setDisabledAction, setRoleAction } from "./actions";

export const metadata: Metadata = { title: "Tài khoản quản trị", robots: { index: false } };

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
const box = "rounded border border-black/15 px-2 py-1";
const btn = "rounded border border-black/20 px-2 py-0.5 text-xs hover:bg-black/5";

export default function AccountsPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
      <p className="text-sm">
        <Link href="/quan-tri" className="underline">← Quản trị</Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold">Tài khoản quản trị</h1>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <Panel />
      </Suspense>
    </main>
  );
}

async function Panel() {
  const admin = await requireAdmin();
  if (admin.role !== "owner") {
    return (
      <p className="mt-6 text-sm text-muted">
        Chỉ tài khoản chủ quản lý được tài khoản. Bạn có thể <Link href="/quan-tri/doi-mat-khau" className="underline">đổi mật khẩu của mình</Link>.
      </p>
    );
  }
  const users = await db().adminUser.findMany({
    orderBy: [{ disabledAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
    include: { _count: { select: { sessions: true } } },
  });

  return (
    <>
      <h2 className="mt-6 font-semibold">Thêm tài khoản</h2>
      <ActionForm action={createAccountAction} className="mt-2 flex flex-wrap items-end gap-2 text-sm">
        <label>
          Email
          <input name="email" type="email" required className={`block w-72 ${box}`} />
        </label>
        <label>
          Quyền
          <select name="role" defaultValue="admin" className={`block ${box}`}>
            {ROLES.map((r) => (
              <option key={r} value={r}>{ROLE_LABEL[r]} ({ROLE_HINT[r]})</option>
            ))}
          </select>
        </label>
        <button className="rounded bg-brand px-3 py-1.5 text-white">Tạo</button>
      </ActionForm>
      <p className="mt-1 text-xs text-muted">
        Hệ thống cấp mật khẩu tạm hiện một lần. Gửi riêng cho người dùng; lần đăng nhập đầu họ phải đổi mật khẩu.
      </p>

      <h2 className="mt-8 font-semibold">Danh sách</h2>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-muted">
            <tr>
              <th className="py-1">Email</th>
              <th>Quyền</th>
              <th>Trạng thái</th>
              <th>Đăng nhập gần nhất</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const self = u.id === admin.id;
              const role = toRole(u.role);
              return (
                <tr key={u.id} className={`border-t border-black/10 align-top ${u.disabledAt ? "text-muted" : ""}`}>
                  <td className="py-2">
                    {u.email}
                    {self && <span className="ml-1 text-xs text-muted">(bạn)</span>}
                  </td>
                  <td className="py-2">{ROLE_LABEL[role]}</td>
                  <td className="py-2">
                    {u.disabledAt ? `Đã khóa ${fmt.format(u.disabledAt)}` : u.mustChangePassword ? "Chờ đổi mật khẩu tạm" : "Hoạt động"}
                    {!u.disabledAt && u._count.sessions > 0 && <span className="block text-xs text-muted">{u._count.sessions} phiên</span>}
                  </td>
                  <td className="py-2">{u.lastLoginAt ? fmt.format(u.lastLoginAt) : "Chưa"}</td>
                  <td className="space-y-1 py-2">
                    {self ? (
                      <Link href="/quan-tri/doi-mat-khau" className="text-xs underline">Đổi mật khẩu</Link>
                    ) : (
                      <>
                        <ActionForm action={setRoleAction} confirm={`Đổi quyền ${u.email}?`} className="flex gap-1">
                          <input type="hidden" name="id" value={u.id} />
                          <label className="sr-only" htmlFor={`role-${u.id}`}>Quyền của {u.email}</label>
                          <select id={`role-${u.id}`} name="role" defaultValue={role} className="rounded border border-black/15 px-1 text-xs">
                            {ROLES.map((r) => (
                              <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                            ))}
                          </select>
                          <button className={btn}>Đổi quyền</button>
                        </ActionForm>
                        <ActionForm action={setDisabledAction} confirm={u.disabledAt ? undefined : `Khóa ${u.email}? Mọi phiên đăng nhập bị thoát.`}>
                          <input type="hidden" name="id" value={u.id} />
                          <input type="hidden" name="disabled" value={u.disabledAt ? "false" : "true"} />
                          <button className={btn}>{u.disabledAt ? "Mở khóa" : "Khóa"}</button>
                        </ActionForm>
                        <ActionForm action={resetPasswordAction} confirm={`Cấp mật khẩu tạm mới cho ${u.email}? Mật khẩu cũ hết hiệu lực.`}>
                          <input type="hidden" name="id" value={u.id} />
                          <button className={btn}>Cấp mật khẩu tạm</button>
                        </ActionForm>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted">
        Luôn phải còn ít nhất một tài khoản Chủ đang hoạt động. Mọi thao tác ở đây được ghi vào{" "}
        <Link href="/quan-tri/nhat-ky" className="underline">nhật ký</Link>.
      </p>
    </>
  );
}
