"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { AccountError, createAccount, resetPassword, setDisabled, setRole, type Role } from "@/lib/admin/accounts";
import { toRole } from "@/lib/admin/roles";
import { clientIp } from "@/lib/rate-limit";

export type FormState = { error?: string; ok?: string };

async function run(fn: (ip: string) => Promise<string>): Promise<FormState> {
  try {
    const ok = await fn(clientIp(await headers()));
    revalidatePath("/quan-tri/tai-khoan");
    return { ok };
  } catch (err) {
    if (err instanceof AccountError) return { error: err.message };
    console.error("[admin] tài khoản lỗi", err);
    return { error: "Lỗi không rõ, xem log máy chủ." };
  }
}

// Giá trị lạ thành "support" (quyền thấp nhất); setRole/createAccount kiểm tra lại.
const role = (form: FormData): Role => toRole(form.get("role"));

export async function createAccountAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ip) => {
    const admin = await requireAdmin();
    const r = await createAccount(admin, String(form.get("email") ?? ""), role(form), ip);
    return `Đã tạo ${r.email}. Mật khẩu tạm (chỉ hiện một lần, gửi riêng cho người dùng): ${r.password}`;
  });
}

export async function setRoleAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ip) => {
    const admin = await requireAdmin();
    await setRole(admin, String(form.get("id")), role(form), ip);
    return "Đã đổi quyền, người dùng phải đăng nhập lại.";
  });
}

export async function setDisabledAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ip) => {
    const admin = await requireAdmin();
    const disabled = form.get("disabled") === "true";
    await setDisabled(admin, String(form.get("id")), disabled, ip);
    return disabled ? "Đã khóa và đăng xuất mọi phiên." : "Đã mở khóa.";
  });
}

export async function resetPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ip) => {
    const admin = await requireAdmin();
    const r = await resetPassword(admin, String(form.get("id")), ip);
    return `Mật khẩu tạm cho ${r.email} (chỉ hiện một lần): ${r.password}`;
  });
}
