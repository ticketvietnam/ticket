"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import {
  AfterSalesError,
  cancelRequestByCustomer,
  createRequest,
  orderByAccess,
  respondQuote,
} from "@/lib/booking/aftersales";
import { cancelHold } from "@/lib/booking/orders";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

export type FormState = { error?: string; ok?: string };

const limit = createRateLimiter(10, 10 * 60_000);

/** Mọi thao tác của khách đều xác minh bằng mã đơn + mã truy cập trong link. */
async function guard(form: FormData) {
  if (!limit(clientIp(await headers()))) throw new AfterSalesError("Thao tác quá nhiều, vui lòng thử lại sau ít phút.");
  const order = await orderByAccess(String(form.get("code") ?? ""), String(form.get("t") ?? ""));
  if (!order) throw new AfterSalesError("Không tìm thấy đơn.");
  return order;
}

async function run(fn: () => Promise<string>): Promise<FormState> {
  try {
    const ok = await fn();
    refresh();
    return { ok };
  } catch (err) {
    if (err instanceof AfterSalesError) return { error: err.message };
    console.error("[don] thao tác của khách lỗi", err);
    return { error: "Có lỗi, vui lòng thử lại hoặc liên hệ hỗ trợ." };
  }
}

export async function customerCancelHold(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const order = await guard(form);
    if (order.status !== "HELD") throw new AfterSalesError("Đơn không còn ở trạng thái giữ chỗ.");
    try {
      await cancelHold(order.id, "CANCELLED");
    } catch {
      throw new AfterSalesError("Chưa hủy được với hãng, vui lòng thử lại sau ít phút.");
    }
    return "Đã hủy chỗ giữ.";
  });
}

export async function customerCreateRequest(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const order = await guard(form);
    await createRequest(order.id, String(form.get("kind") ?? ""), String(form.get("note") ?? ""));
    return "Đã gửi yêu cầu. Chúng tôi sẽ báo phí qua email.";
  });
}

export async function customerRespondQuote(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const order = await guard(form);
    const accept = form.get("accept") === "true";
    await respondQuote(order.id, String(form.get("requestId") ?? ""), accept);
    return accept ? "Đã xác nhận. Chúng tôi đang xử lý với hãng." : "Đã hủy yêu cầu.";
  });
}

export async function customerCancelRequest(_: FormState, form: FormData): Promise<FormState> {
  return run(async () => {
    const order = await guard(form);
    await cancelRequestByCustomer(order.id, String(form.get("requestId") ?? ""));
    return "Đã hủy yêu cầu.";
  });
}

export async function customerSaveInvoiceBuyer(_: FormState, form: FormData): Promise<FormState> {
  const { InvoiceError, saveBuyer } = await import("@/lib/invoice");
  try {
    const order = await guard(form);
    const type = form.get("buyerType") === "COMPANY" ? "COMPANY" : "PERSONAL";
    await saveBuyer(order.id, {
      type,
      name: String(form.get("name") ?? ""),
      taxCode: String(form.get("taxCode") ?? ""),
      address: String(form.get("address") ?? ""),
      email: String(form.get("email") ?? order.contactEmail),
      idNumber: String(form.get("idNumber") ?? ""),
    });
    refresh();
    return { ok: "Đã lưu thông tin xuất hóa đơn." };
  } catch (err) {
    if (err instanceof InvoiceError || err instanceof AfterSalesError) return { error: err.message };
    console.error("[don] lưu thông tin hóa đơn lỗi", err);
    return { error: "Có lỗi, vui lòng thử lại." };
  }
}
