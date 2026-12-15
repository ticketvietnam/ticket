import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/ActionForm";
import { vnd } from "@/components/flights/format";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { flagOn } from "@/lib/flag-store";
import { FLAGS } from "@/lib/flags";
import { invoiceConfig } from "@/lib/invoice";
import { VAT_RATES } from "@/lib/invoice/build";
import { invoiceProvider } from "@/lib/invoice/provider";
import { markAdjusted, retryInvoice, saveInvoiceSettings } from "./actions";

export const metadata: Metadata = { title: "Hóa đơn điện tử", robots: { index: false } };

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
const STATUS: Record<string, string> = { PENDING: "Chờ lập", ISSUED: "Đã lập", FAILED: "Lỗi", SKIPPED: "Không lập" };
const box = "rounded border border-black/15 px-1 py-0.5";

export default function InvoicePage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <p className="text-sm">
        <Link href="/quan-tri" className="underline">
          ← Quản trị
        </Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold">Hóa đơn điện tử</h1>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <Panel />
      </Suspense>
    </main>
  );
}

async function Panel() {
  const admin = await requireAdmin({ can: "finance" });
  const owner = admin.role === "owner";
  const [cfg, live, invoices] = await Promise.all([
    invoiceConfig(),
    flagOn(FLAGS.invoiceIssue),
    db().eInvoice.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { order: { select: { code: true, mode: true, refundedAmount: true } } } }),
  ]);
  const provider = invoiceProvider();

  return (
    <>
      <p className="mt-2 text-sm text-muted">
        Nhà cung cấp: <strong>{provider?.name ?? "chưa cấu hình (INVOICE_PROVIDER)"}</strong> · Công tắc tự lập:{" "}
        <strong>{live ? "bật" : "tắt"}</strong> · Đơn dữ liệu mẫu luôn lập bằng bản thử, số dạng THU-xxxxxxx.
      </p>

      <h2 className="mt-6 font-semibold">Cách lập hóa đơn (kế toán chọn)</h2>
      <ActionForm action={saveInvoiceSettings} className="mt-2 flex flex-wrap items-end gap-3 text-sm">
        <label>
          Ghi doanh thu
          <select name="mode" defaultValue={cfg.mode} disabled={!owner} className={`block ${box}`}>
            <option value="service_fee">Chỉ phí dịch vụ (đại lý)</option>
            <option value="full">Toàn bộ tiền vé</option>
          </select>
        </label>
        <label>
          Phí ghi hóa đơn khi đơn không có phí dịch vụ (VND, gồm thuế)
          <input name="serviceFee" defaultValue={cfg.serviceFee} inputMode="numeric" disabled={!owner} className={`block w-36 ${box}`} />
        </label>
        <label>
          Thuế suất GTGT
          <select name="vatRate" defaultValue={cfg.vatRate} disabled={!owner} className={`block ${box}`}>
            {VAT_RATES.map((v) => (
              <option key={v} value={v}>
                {/^\d+$/.test(v) ? `${v}%` : v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Chờ khách nhập thông tin (phút sau khi xuất vé)
          <input name="delayMinutes" defaultValue={cfg.delayMinutes} inputMode="numeric" disabled={!owner} className={`block w-24 ${box}`} />
        </label>
        {owner && <button className="rounded bg-brand px-3 py-1 text-white">Lưu</button>}
      </ActionForm>
      <p className="mt-1 text-xs text-muted">
        Cách “chỉ phí dịch vụ” ghi đúng phí đã thu trên đơn theo{" "}
        <Link href="/quan-tri/phi-dich-vu" className="underline">chính sách phí dịch vụ</Link>; phí bằng 0 thì không lập hóa đơn. Hoàn tiền sau khi đã lập: hệ thống đánh dấu “cần điều chỉnh”,
        lập hóa đơn điều chỉnh trên phần mềm HĐĐT rồi ghi số vào đây.
      </p>

      <table className="mt-6 w-full text-left text-sm">
        <thead className="text-muted">
          <tr>
            <th className="py-1">Đơn</th>
            <th>Người mua</th>
            <th>Tiền</th>
            <th>Trạng thái</th>
            <th>Số HĐ</th>
            <th>Ghi chú</th>
          </tr>
        </thead>
        <tbody>
          {invoices.map((i) => (
            <tr key={i.id} className="border-t border-black/10 align-top">
              <td className="py-1 font-mono">
                {i.order.code}
                {i.order.mode === "mock" && <span className="ml-1 text-xs text-muted">mẫu</span>}
              </td>
              <td>
                {i.buyerName}
                {i.buyerTaxCode && <div className="text-xs text-muted">MST {i.buyerTaxCode}</div>}
              </td>
              <td>{i.totalAmount ? vnd.format(i.totalAmount) : ""}</td>
              <td className={i.status === "FAILED" || i.needsAdjustment ? "text-red-700" : ""}>
                {STATUS[i.status] ?? i.status}
                {i.needsAdjustment && <div className="text-xs">Cần điều chỉnh (đã hoàn {vnd.format(i.order.refundedAmount)})</div>}
                {i.issuedAt && <div className="text-xs text-muted">{fmt.format(i.issuedAt)}</div>}
              </td>
              <td className="font-mono text-xs">
                {i.providerInvoiceNo}
                {i.lookupCode && <div>{i.lookupCode}</div>}
              </td>
              <td className="text-xs">
                <span className="text-muted">{i.lastError}</span>
                {owner && i.status === "FAILED" && (
                  <ActionForm action={retryInvoice}>
                    <input type="hidden" name="id" value={i.id} />
                    <button className="underline">Lập lại</button>
                  </ActionForm>
                )}
                {owner && i.needsAdjustment && (
                  <ActionForm action={markAdjusted} className="mt-1 flex gap-1">
                    <input type="hidden" name="id" value={i.id} />
                    <input name="note" placeholder="Số HĐ điều chỉnh" className={`w-32 ${box}`} />
                    <button className="underline">Đã điều chỉnh</button>
                  </ActionForm>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
