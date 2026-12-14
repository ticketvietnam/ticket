"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { endSession, requireAdmin, startSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { FLAG_INFO, isFlagKey } from "@/lib/flags";
import { DUMMY_HASH, verifyPassword } from "@/lib/password";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

const loginLimit = createRateLimiter(5, 60_000);

export type LoginState = { error?: string; email?: string };

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (!loginLimit(clientIp(await headers()))) {
    return { error: "Thử quá nhiều lần, vui lòng đợi một phút.", email: String(form.get("email") ?? "") };
  }
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const user = email ? await db().adminUser.findUnique({ where: { email } }) : null;
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) return { error: "Email hoặc mật khẩu không đúng.", email };
  await startSession(user.id);
  redirect("/quan-tri");
}

export async function logout(): Promise<void> {
  await endSession();
  redirect("/quan-tri/dang-nhap");
}

export async function setFlag(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const key = String(form.get("key") ?? "");
  const enabled = form.get("enabled") === "true";
  if (!isFlagKey(key)) return;
  if (FLAG_INFO[key].ownerOnly && admin.role !== "owner") return;
  await db().featureFlag.upsert({
    where: { key },
    create: { key, enabled, updatedBy: admin.email },
    update: { enabled, updatedBy: admin.email },
  });
  console.info(`[admin] ${admin.email} đặt ${key}=${enabled}`);
  revalidatePath("/quan-tri");
}
