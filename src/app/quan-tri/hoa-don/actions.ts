"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/ops/audit";
import { INVOICE_SETTING } from "@/lib/invoice";
import { VAT_RATES } from "@/lib/invoice/build";

export type FormState = { error?: string; ok?: string };

export async function saveInvoiceSettings(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (admin.role !== "owner") return { error: "Chỉ tài khoản chủ được đổi." };
  const mode = form.get("mode") === "full" ? "full" : "service_fee";
  const fee = String(form.get("serviceFee") ?? "0").replace(/[^\d]/g, "") || "0";
  const vat = String(form.get("vatRate") ?? "8");
  const delay = String(form.get("delayMinutes") ?? "60").replace(/[^\d]/g, "") || "60";
  if (!(VAT_RATES as readonly string[]).includes(vat)) return { error: "Thuế suất không hợp lệ." };
  const values: [string, string][] = [
    [INVOICE_SETTING.mode, mode],
    [INVOICE_SETTING.serviceFee, fee],
    [INVOICE_SETTING.vatRate, vat],
    [INVOICE_SETTING.delay, delay],
  ];
  for (const [key, value] of values) {
    await db().appSetting.upsert({ where: { key }, create: { key, value, updatedBy: admin.email }, update: { value, updatedBy: admin.email } });
  }
  await audit({ actor: admin.email, action: "settings.invoice", detail: Object.fromEntries(values) });
  revalidatePath("/quan-tri/hoa-don");
  return { ok: "Đã lưu." };
}

/** Hóa đơn lỗi: thử lập lại. */
export async function retryInvoice(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (admin.role !== "owner") return { error: "Chỉ tài khoản chủ." };
  await db().eInvoice.updateMany({ where: { id: String(form.get("id")), status: "FAILED" }, data: { status: "PENDING", attempts: 0 } });
  await audit({ actor: admin.email, action: "invoice.retry", target: String(form.get("id")) });
  revalidatePath("/quan-tri/hoa-don");
  return { ok: "Đã đưa về hàng chờ." };
}

/** Đã lập hóa đơn điều chỉnh trên phần mềm HĐĐT. */
export async function markAdjusted(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (admin.role !== "owner") return { error: "Chỉ tài khoản chủ." };
  const note = String(form.get("note") ?? "").trim().slice(0, 200);
  if (!note) return { error: "Ghi số hóa đơn điều chỉnh." };
  await db().eInvoice.updateMany({
    where: { id: String(form.get("id")), needsAdjustment: true },
    data: { needsAdjustment: false, lastError: `Đã điều chỉnh: ${note} (${admin.email})` },
  });
  await audit({ actor: admin.email, action: "invoice.adjusted", target: String(form.get("id")), detail: { note } });
  revalidatePath("/quan-tri/hoa-don");
  return { ok: "Đã ghi nhận." };
}
