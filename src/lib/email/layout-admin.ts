import { db } from "@/lib/db";
import { audit } from "@/lib/ops/audit";
import { EMAIL_LAYOUT_KEYS, EMAIL_LAYOUT_MAX, type EmailLayout } from "./layout";

/** Lưu đầu/chân email (chỉ chủ). Trả lỗi dạng chữ cho form. */
export async function saveEmailLayout(actor: { email: string; role: string }, input: EmailLayout, ip?: string): Promise<string | null> {
  if (actor.role !== "owner") return "Chỉ tài khoản chủ được sửa mẫu email.";
  const clean = (v: string) => v.replace(/\r\n/g, "\n").trim();
  const value = { header: clean(input.header), footer: clean(input.footer) };
  if (value.header.length > EMAIL_LAYOUT_MAX || value.footer.length > EMAIL_LAYOUT_MAX) return `Tối đa ${EMAIL_LAYOUT_MAX} ký tự mỗi phần.`;
  for (const name of ["header", "footer"] as const) {
    const key = EMAIL_LAYOUT_KEYS[name];
    await db().appSetting.upsert({
      where: { key },
      create: { key, value: value[name], updatedBy: actor.email },
      update: { value: value[name], updatedBy: actor.email },
    });
  }
  await audit({ actor: actor.email, action: "settings.email", detail: value, ip });
  return null;
}
