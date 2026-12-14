"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { endSession, requireAdmin, startSession } from "@/lib/auth";
import { requeueEmail } from "@/lib/email/outbox";
import { cancelHold, createPayment, markPaid, refreshHold } from "@/lib/booking/orders";
import { SETTINGS } from "@/lib/settings";
import { BUSINESS_FIELDS, businessKey } from "@/lib/site/business";
import { db } from "@/lib/db";
import { FLAG_INFO, isFlagKey } from "@/lib/flags";
import { DUMMY_HASH, verifyPassword } from "@/lib/password";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

const loginLimit = createRateLimiter(5, 60_000);
// Chống dò mật khẩu một tài khoản từ nhiều IP: 10 lần sai / 15 phút mỗi email.
const emailLimit = createRateLimiter(10, 15 * 60_000);

export type LoginState = { error?: string; email?: string };

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (!loginLimit(clientIp(await headers()))) {
    return { error: "Thử quá nhiều lần, vui lòng đợi một phút.", email: String(form.get("email") ?? "") };
  }
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (email && !emailLimit(email)) {
    return { error: "Tài khoản tạm khóa đăng nhập 15 phút do thử sai nhiều lần.", email };
  }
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

export async function cancelOrder(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = String(form.get("id") ?? "");
  try {
    await cancelHold(id, "CANCELLED");
    console.info(`[admin] ${admin.email} hủy chỗ giữ đơn ${id}`);
  } catch {
    // Lỗi đã ghi vào lastError của đơn, hiện trên trang.
  }
  revalidatePath("/quan-tri/don-hang");
}

export async function refreshOrder(form: FormData): Promise<void> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  try {
    await refreshHold(id);
  } catch (err) {
    await db().flightOrder.update({
      where: { id },
      data: { lastError: `Kiểm tra lỗi: ${err instanceof Error ? err.message : String(err)}`.slice(0, 500) },
    });
  }
  revalidatePath("/quan-tri/don-hang");
}

/** Chủ doanh nghiệp xác nhận khách đã chuyển khoản (ngoài cổng thanh toán). */
export async function confirmManualPayment(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  if (admin.role !== "owner") return;
  const id = String(form.get("id") ?? "");
  const ref = String(form.get("ref") ?? "").trim().slice(0, 100);
  if (!ref) return;
  try {
    const payment = await createPayment(id, "manual", admin.email);
    const r = await markPaid(payment.seq, payment.amount, ref, { by: admin.email, ref });
    console.info(`[admin] ${admin.email} xác nhận chuyển khoản đơn ${id} (${ref}): ${r}`);
  } catch (err) {
    await db().flightOrder.update({
      where: { id },
      data: { lastError: `Xác nhận thanh toán lỗi: ${err instanceof Error ? err.message : String(err)}`.slice(0, 500) },
    });
  }
  revalidatePath("/quan-tri/don-hang");
}

/** Gửi lại một email của đơn (chỉ chủ doanh nghiệp, tránh gửi nhầm hàng loạt cho khách). */
export async function resendEmail(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  if (admin.role !== "owner") return;
  const id = String(form.get("emailId") ?? "");
  if (!id) return;
  await requeueEmail(id);
  console.info(`[admin] ${admin.email} gửi lại email ${id}`);
  revalidatePath("/quan-tri/don-hang");
}

/** Chủ doanh nghiệp duyệt xuất vé cho đơn vượt hạn mức. Vẫn cần công tắc xuất vé đang bật. */
export async function approveIssue(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  if (admin.role !== "owner") return;
  const id = String(form.get("id") ?? "");
  await db().flightOrder.updateMany({ where: { id, status: "PAID" }, data: { issueApprovedBy: admin.email } });
  console.info(`[admin] ${admin.email} duyệt xuất vé đơn ${id}`);
  revalidatePath("/quan-tri/don-hang");
}

export async function saveSettings(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  if (admin.role !== "owner") return;
  for (const s of Object.values(SETTINGS)) {
    const raw = String(form.get(s.key) ?? "").replace(/[^\d]/g, "");
    if (!raw) continue;
    await db().appSetting.upsert({
      where: { key: s.key },
      create: { key: s.key, value: raw, updatedBy: admin.email },
      update: { value: raw, updatedBy: admin.email },
    });
  }
  console.info(`[admin] ${admin.email} cập nhật hạn mức xuất vé`);
  revalidatePath("/quan-tri");
}

/** Chủ doanh nghiệp cập nhật thông tin công khai trên các trang pháp lý. */
export async function saveBusinessInfo(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  if (admin.role !== "owner") return;
  for (const f of BUSINESS_FIELDS) {
    const key = businessKey(f.name);
    const value = String(form.get(key) ?? "").trim().slice(0, 300);
    await db().appSetting.upsert({
      where: { key },
      create: { key, value, updatedBy: admin.email },
      update: { value, updatedBy: admin.email },
    });
  }
  console.info(`[admin] ${admin.email} cập nhật thông tin doanh nghiệp`);
  revalidatePath("/quan-tri/doanh-nghiep");
}
