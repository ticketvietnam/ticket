"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { saveEmailLayout } from "@/lib/email/layout-admin";
import { clientIp } from "@/lib/rate-limit";

export type FormState = { error?: string; ok?: string };

export async function saveLayout(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const error = await saveEmailLayout(
    admin,
    { header: String(form.get("header") ?? ""), footer: String(form.get("footer") ?? "") },
    clientIp(await headers()),
  );
  if (error) return { error };
  revalidatePath("/quan-tri/mau-email");
  return { ok: "Đã lưu. Email gửi từ giờ dùng đầu/chân mới." };
}
