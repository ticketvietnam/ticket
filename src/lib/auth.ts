import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { newSessionToken, sessionId } from "@/lib/password";

export const SESSION_COOKIE = "tvn_admin";
const SESSION_DAYS = 7;

export type Admin = { id: string; email: string; role: "owner" | "admin" };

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
    include: { user: { select: { id: true, email: true, role: true } } },
  });
  if (!session || session.expiresAt < new Date()) return null;
  const role = session.user.role === "owner" ? "owner" : "admin";
  return { id: session.user.id, email: session.user.email, role };
}

/** Bắt buộc đăng nhập; chưa đăng nhập thì chuyển tới trang đăng nhập. */
export async function requireAdmin(): Promise<Admin> {
  const admin = await currentAdmin();
  if (!admin) redirect("/quan-tri/dang-nhap");
  return admin;
}
