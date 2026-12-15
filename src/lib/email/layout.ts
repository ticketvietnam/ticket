import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/** Đầu và chân email khách, chủ doanh nghiệp sửa ở /quan-tri/mau-email (AppSetting email.header, email.footer). */
export type EmailLayout = { header: string; footer: string };

export const EMAIL_LAYOUT_KEYS = { header: "email.header", footer: "email.footer" } as const;
export const EMAIL_LAYOUT_MAX = 1_000;
export const DEFAULT_FOOTER = "Email tự động từ ticketvietnam.";
export const NO_LAYOUT: EmailLayout = { header: "", footer: "" };

type Tx = Prisma.TransactionClient | PrismaClient;

export async function getEmailLayout(tx: Tx = db()): Promise<EmailLayout> {
  const rows = await tx.appSetting.findMany({ where: { key: { in: Object.values(EMAIL_LAYOUT_KEYS) } } });
  const get = (k: string) => rows.find((r) => r.key === k)?.value.trim() ?? "";
  return { header: get(EMAIL_LAYOUT_KEYS.header), footer: get(EMAIL_LAYOUT_KEYS.footer) };
}
