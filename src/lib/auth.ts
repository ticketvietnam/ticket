import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { newSessionToken, sessionId } from "@/lib/password";
import { can, toRole, type Capability, type Role } from "@/lib/admin/roles";

export const SESSION_COOKIE = "tvn_admin";
const SESSION_DAYS = 7;

export type Admin = { id: string; email: string; role: Role; mustChangePassword?: boolean };

/** Tạo phiên mới và đặt cookie. Chỉ gọi trong Server Action. */
export async function startSession(userId: string): Promise<void> {
  const { token, id } = newSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db().adminSession.create({ data: { id, userId, expiresAt } });
  // Dọn phiên hết hạn của người này.
  await db().adminSession.deleteMany({ where: { userId, expiresAt: { lt: new Date() } } });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db().adminSession.deleteMany({ where: { id: sessionId(token) } });
  jar.delete(SESSION_COOKIE);
}

/** Người quản trị đang đăng nhập, hoặc null. */
export async function currentAdmin(): Promise<Admin | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db().adminSession.findUnique({
    where: { id: sessionId(token) },
    include: { user: { select: { id: true, email: true, role: true, disabledAt: true, mustChangePassword: true } } },
  });
  if (!session || session.expiresAt < new Date() || session.user.disabledAt) return null;
  const role = toRole(session.user.role);
  return { id: session.user.id, email: session.user.email, role, mustChangePassword: session.user.mustChangePassword };
}

/** Mã phiên hiện tại (SHA-256 của token trong cookie), hoặc null. */
export async function currentSessionId(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? sessionId(token) : null;
}

/**
 * Bắt buộc đăng nhập; chưa đăng nhập thì chuyển tới trang đăng nhập.
 * Tài khoản đang dùng mật khẩu tạm bị chuyển tới trang đổi mật khẩu (trừ chính trang đó).
 */
export async function requireAdmin(opts: { allowPasswordChange?: boolean; can?: Capability } = {}): Promise<Admin> {
  const admin = await currentAdmin();
  if (!admin) redirect("/quan-tri/dang-nhap");
  if (admin.mustChangePassword && !opts.allowPasswordChange) redirect("/quan-tri/doi-mat-khau");
  // Thiếu quyền: về trang quản trị kèm thông báo (dùng được cả trong trang và server action).
  if (opts.can && !can(admin, opts.can)) redirect("/quan-tri?quyen=0");
  return admin;
}
