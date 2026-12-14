"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { currentSessionId, requireAdmin } from "@/lib/auth";
import { AccountError, changeOwnPassword } from "@/lib/admin/accounts";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

export type FormState = { error?: string; ok?: string };
const limit = createRateLimiter(5, 15 * 60_000);

export async function changePasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin({ allowPasswordChange: true });
  if (!limit(admin.id)) return { error: "Thử quá nhiều lần, đợi 15 phút." };
  const next = String(form.get("next") ?? "");
  if (next !== String(form.get("confirm") ?? "")) return { error: "Hai lần nhập mật khẩu mới không khớp." };
  try {
    await changeOwnPassword(admin, String(form.get("current") ?? ""), next, await currentSessionId(), clientIp(await headers()));
  } catch (err) {
    if (err instanceof AccountError) return { error: err.message };
    throw err;
  }
  redirect("/quan-tri");
}
