import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { audit } from "@/lib/ops/audit";
import { hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from "@/lib/password";
import type { Admin } from "@/lib/auth";

export class AccountError extends Error {}

export type Role = "owner" | "admin";
export const ROLE_LABEL: Record<Role, string> = { owner: "Chủ", admin: "Quản trị" };
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Mật khẩu tạm 16 ký tự, chỉ hiện một lần cho chủ; người nhận buộc đổi khi đăng nhập. */
export function tempPassword(): string {
  return randomBytes(12).toString("base64url");
}

export function checkNewPassword(pw: string, email?: string): string | null {
  if (pw.length < MIN_PASSWORD_LENGTH) return `Mật khẩu cần ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`;
  if (pw.length > 200) return "Mật khẩu quá dài.";
  if (email && pw.toLowerCase().includes(email.split("@")[0].toLowerCase())) return "Mật khẩu không được chứa tên email.";
  if (new Set(pw).size < 6) return "Mật khẩu quá đơn giản.";
  return null;
}

function requireOwner(actor: Admin) {
  if (actor.role !== "owner") throw new AccountError("Chỉ tài khoản chủ được quản lý tài khoản.");
}

async function activeOwners(): Promise<number> {
  return db().adminUser.count({ where: { role: "owner", disabledAt: null } });
}

export async function createAccount(actor: Admin, emailRaw: string, role: Role, ip?: string) {
  requireOwner(actor);
  const email = emailRaw.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) throw new AccountError("Email không hợp lệ.");
  if (role !== "owner" && role !== "admin") throw new AccountError("Quyền không hợp lệ.");
  if (await db().adminUser.findUnique({ where: { email } })) throw new AccountError("Email này đã có tài khoản.");
  const password = tempPassword();
  const user = await db().adminUser.create({
    data: { email, role, passwordHash: await hashPassword(password), mustChangePassword: true },
  });
  await audit({ actor: actor.email, action: "admin.create", target: email, detail: { role }, ip });
  return { id: user.id, email, password };
}

async function target(actor: Admin, id: string) {
  requireOwner(actor);
  if (id === actor.id) throw new AccountError("Không tự đổi quyền hoặc khóa chính mình.");
  const user = await db().adminUser.findUnique({ where: { id } });
  if (!user) throw new AccountError("Không tìm thấy tài khoản.");
  return user;
}

export async function setRole(actor: Admin, id: string, role: Role, ip?: string) {
  if (role !== "owner" && role !== "admin") throw new AccountError("Quyền không hợp lệ.");
  const user = await target(actor, id);
  if (user.role === role) return;
  if (user.role === "owner" && !user.disabledAt && (await activeOwners()) <= 1) {
    throw new AccountError("Phải còn ít nhất một tài khoản chủ đang hoạt động.");
  }
  await db().adminUser.update({ where: { id }, data: { role } });
  // Quyền đổi thì phiên cũ phải đăng nhập lại.
  await db().adminSession.deleteMany({ where: { userId: id } });
  await audit({ actor: actor.email, action: "admin.role", target: user.email, detail: { from: user.role, to: role }, ip });
}

export async function setDisabled(actor: Admin, id: string, disabled: boolean, ip?: string) {
  const user = await target(actor, id);
  if (disabled && user.role === "owner" && !user.disabledAt && (await activeOwners()) <= 1) {
    throw new AccountError("Phải còn ít nhất một tài khoản chủ đang hoạt động.");
  }
  await db().adminUser.update({ where: { id }, data: { disabledAt: disabled ? new Date() : null } });
  if (disabled) await db().adminSession.deleteMany({ where: { userId: id } });
  await audit({ actor: actor.email, action: disabled ? "admin.disable" : "admin.enable", target: user.email, ip });
}

export async function resetPassword(actor: Admin, id: string, ip?: string) {
  const user = await target(actor, id);
  const password = tempPassword();
  await db().adminUser.update({
    where: { id },
    data: { passwordHash: await hashPassword(password), mustChangePassword: true },
  });
  await db().adminSession.deleteMany({ where: { userId: id } });
  await audit({ actor: actor.email, action: "admin.reset_password", target: user.email, ip });
  return { email: user.email, password };
}

/** Người đang đăng nhập tự đổi mật khẩu. Giữ phiên hiện tại, xóa các phiên khác. */
export async function changeOwnPassword(
  actor: Admin,
  current: string,
  next: string,
  currentSessionId: string | null,
  ip?: string,
) {
  const user = await db().adminUser.findUnique({ where: { id: actor.id } });
  if (!user || !(await verifyPassword(current, user.passwordHash))) throw new AccountError("Mật khẩu hiện tại không đúng.");
  const problem = checkNewPassword(next, user.email);
  if (problem) throw new AccountError(problem);
  if (current === next) throw new AccountError("Mật khẩu mới phải khác mật khẩu cũ.");
  await db().adminUser.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(next), mustChangePassword: false },
  });
  await db().adminSession.deleteMany({
    where: { userId: user.id, ...(currentSessionId ? { id: { not: currentSessionId } } : {}) },
  });
  await audit({ actor: user.email, action: "auth.password_change", target: user.email, ip });
}
