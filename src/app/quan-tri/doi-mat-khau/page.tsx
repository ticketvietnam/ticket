import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/ActionForm";
import { requireAdmin } from "@/lib/auth";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";
import { changePasswordAction } from "./actions";

export const metadata: Metadata = { title: "Đổi mật khẩu", robots: { index: false } };
const box = "mt-1 block w-full rounded border border-black/15 px-3 py-2";

export default function ChangePasswordPage() {
  return (
    <main className="mx-auto w-full max-w-sm flex-1 px-4 py-12">
      <h1 className="text-xl font-semibold">Đổi mật khẩu</h1>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <Panel />
      </Suspense>
    </main>
  );
}

async function Panel() {
  const admin = await requireAdmin({ allowPasswordChange: true });
  return (
    <>
      {admin.mustChangePassword ? (
        <p className="mt-2 rounded bg-amber-50 p-2 text-sm text-amber-900">
          Bạn đang dùng mật khẩu tạm. Hãy đặt mật khẩu riêng trước khi tiếp tục.
        </p>
      ) : (
        <p className="mt-2 text-sm">
          <Link href="/quan-tri" className="underline">← Quản trị</Link>
        </p>
      )}
      <ActionForm action={changePasswordAction} className="mt-4 space-y-3 text-sm">
        <input type="hidden" name="username" value={admin.email} autoComplete="username" />
        <label className="block">
          Mật khẩu hiện tại
          <input name="current" type="password" required autoComplete="current-password" className={box} />
        </label>
        <label className="block">
          Mật khẩu mới (ít nhất {MIN_PASSWORD_LENGTH} ký tự)
          <input name="next" type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" className={box} />
        </label>
        <label className="block">
          Nhập lại mật khẩu mới
          <input name="confirm" type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" className={box} />
        </label>
        <button className="w-full rounded bg-brand px-3 py-2 text-white">Lưu mật khẩu</button>
      </ActionForm>
      <p className="mt-3 text-xs text-muted">Sau khi đổi, các phiên đăng nhập khác của bạn bị thoát.</p>
    </>
  );
}
