"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createRule, deleteRule, FeeRuleError, setRuleActive, updateRule } from "@/lib/pricing/admin";
import { parseRuleForm } from "@/lib/pricing/fees";
import { clientIp } from "@/lib/rate-limit";

export type FormState = { error?: string; ok?: string };

async function run(fn: (ip: string) => Promise<string>): Promise<FormState> {
  try {
    const ok = await fn(clientIp(await headers()));
    revalidatePath("/quan-tri/phi-dich-vu");
    return { ok };
  } catch (err) {
    if (err instanceof FeeRuleError) return { error: err.message };
    console.error("[admin] phí dịch vụ lỗi", err);
    return { error: "Lỗi không rõ, xem log máy chủ." };
  }
}

function read(form: FormData) {
  const r = parseRuleForm((k) => {
    const v = form.get(k);
    return typeof v === "string" ? v : null;
  });
  if ("error" in r) throw new FeeRuleError(r.error);
  return r.value;
}

export async function createRuleAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ip) => {
    const admin = await requireAdmin();
    const r = await createRule(admin, read(form), ip);
    return `Đã thêm “${r.name}”. Lượt tìm mới áp dụng ngay.`;
  });
}

export async function updateRuleAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ip) => {
    const admin = await requireAdmin();
    await updateRule(admin, String(form.get("id")), read(form), ip);
    return "Đã lưu. Đơn đã đặt giữ nguyên phí cũ.";
  });
}

export async function toggleRuleAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ip) => {
    const admin = await requireAdmin();
    const active = form.get("active") === "true";
    await setRuleActive(admin, String(form.get("id")), active, ip);
    return active ? "Đã bật." : "Đã tắt.";
  });
}

export async function deleteRuleAction(_: FormState, form: FormData): Promise<FormState> {
  return run(async (ip) => {
    const admin = await requireAdmin();
    await deleteRule(admin, String(form.get("id")), ip);
    return "Đã xóa.";
  });
}
