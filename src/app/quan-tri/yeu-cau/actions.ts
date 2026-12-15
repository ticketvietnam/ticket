"use server";

import { revalidatePath } from "next/cache";
import { can } from "@/lib/admin/roles";
import { requireAdmin } from "@/lib/auth";
import {
  AfterSalesError,
  completeRequest,
  giveUpIssue,
  quoteRequest,
  recordRefund,
  rejectRequest,
  retryIssue,
} from "@/lib/booking/aftersales";
import { cancelBooking } from "@/lib/tripota";
import { db } from "@/lib/db";
import { audit } from "@/lib/ops/audit";

export type FormState = { error?: string; ok?: string };

const money = (form: FormData, key: string) => Number(String(form.get(key) ?? "0").replace(/[^\d]/g, "") || "0");

async function run(fn: () => Promise<string>): Promise<FormState> {
  try {
    const ok = await fn();
    revalidatePath("/quan-tri/yeu-cau");
    revalidatePath("/quan-tri/don-hang", "layout");
    return { ok };
  } catch (err) {
    if (err instanceof AfterSalesError) return { error: err.message };
    console.error("[admin] sau bán lỗi", err);
    return { error: err instanceof Error ? err.message.slice(0, 300) : "Lỗi không rõ" };
  }
}

async function owner() {
  const admin = await requireAdmin();
  if (admin.role !== "owner") throw new AfterSalesError("Chỉ tài khoản chủ được thao tác tiền.");
  return admin;
}

/** Người xử lý yêu cầu (Chủ, Quản trị, CSKH). Báo lỗi bằng chữ vì chạy trong run(). */
async function handler() {
  const admin = await requireAdmin();
  if (!can(admin, "requests")) throw new AfterSalesError("Tài khoản của bạn chỉ được xem, không xử lý yêu cầu.");
  return admin;
}

export async function adminQuote(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await handler();
    const amount = await quoteRequest(
      String(form.get("id")),
      { airlineAmount: money(form, "airlineAmount"), airlineFee: money(form, "airlineFee"), serviceFee: money(form, "serviceFee") },
      String(form.get("note") ?? ""),
      admin.email,
    );
    await audit({ actor: admin.email, action: "request.quote", target: String(form.get("id")), detail: { amount } });
    return `Đã gửi báo phí ${amount.toLocaleString("vi-VN")} đ cho khách.`;
  });
}

export async function adminReject(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await handler();
    await rejectRequest(String(form.get("id")), String(form.get("note") ?? ""), admin.email);
    await audit({ actor: admin.email, action: "request.reject", target: String(form.get("id")) });
    return "Đã từ chối và báo khách.";
  });
}

export async function adminComplete(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await handler();
    await completeRequest(String(form.get("id")), String(form.get("note") ?? ""), admin.email);
    await audit({ actor: admin.email, action: "request.complete", target: String(form.get("id")) });
    return "Đã hoàn tất và báo khách.";
  });
}

export async function adminRecordRefund(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await owner();
    const r = await recordRefund({
      orderId: String(form.get("orderId")),
      requestId: String(form.get("requestId") ?? "") || null,
      amount: money(form, "amount"),
      method: String(form.get("method") ?? ""),
      reference: String(form.get("reference") ?? ""),
      note: String(form.get("note") ?? ""),
      by: admin.email,
    });
    await audit({ actor: admin.email, action: "refund.record", target: r.orderId, detail: { amount: r.amount, method: String(form.get("method") ?? ""), reference: String(form.get("reference") ?? "") } });
    return "Đã ghi nhận hoàn tiền và báo khách.";
  });
}

export async function adminRetryIssue(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await owner();
    await retryIssue(String(form.get("orderId")));
    await audit({ actor: admin.email, action: "order.retry_issue", target: String(form.get("orderId")) });
    return "Đã đưa đơn về hàng chờ xuất vé.";
  });
}

export async function adminGiveUpIssue(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const admin = await owner();
    const id = String(form.get("orderId"));
    await giveUpIssue(id, admin.email);
    await audit({ actor: admin.email, action: "order.give_up_issue", target: id });
    // Nhả chỗ đang giữ với hãng; lỗi thì ghi lại để làm tay, không chặn bước hoàn tiền.
    const o = await db().flightOrder.findUniqueOrThrow({ where: { id } });
    if (o.bookingCode) {
      await cancelBooking(o.mode, o.system, o.bookingCode).catch(async (err) => {
        await db().flightOrder.update({
          where: { id },
          data: { lastError: `${o.lastError ?? ""} · Hủy chỗ với hãng lỗi: ${err instanceof Error ? err.message : err}`.slice(0, 500) },
        });
      });
    }
    return "Đã chuyển sang chờ hoàn tiền.";
  });
}
