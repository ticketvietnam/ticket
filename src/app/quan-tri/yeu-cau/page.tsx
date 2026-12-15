import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/ActionForm";
import { vnd } from "@/components/flights/format";
import { can } from "@/lib/admin/roles";
import { requireAdmin } from "@/lib/auth";
import { KIND_LABEL, REFUND_METHOD_LABEL, REQUEST_STATUS_LABEL } from "@/lib/booking/aftersales";
import { STATUS_LABEL } from "@/lib/booking/orders";
import { db } from "@/lib/db";
import {
  adminComplete,
  adminGiveUpIssue,
  adminQuote,
  adminRecordRefund,
  adminReject,
  adminRetryIssue,
} from "./actions";

export const metadata: Metadata = { title: "Đổi, hoàn vé", robots: { index: false } };

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
const input = "rounded border border-black/15 px-1 py-0.5";

export default function RequestsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <p className="text-sm">
        <Link href="/quan-tri" className="underline">
          ← Quản trị
        </Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold">Đổi, hoàn vé và hoàn tiền</h1>
      <p className="mt-1 text-sm text-muted">
        Quy trình: khách gửi yêu cầu → kiểm điều kiện vé với hãng → báo phí → khách đồng ý trên trang đơn → làm với hãng →
        ghi nhận hoàn tiền hoặc hoàn tất. Mọi bước đều gửi email cho khách.
      </p>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <Panel />
      </Suspense>
    </main>
  );
}

function RefundForm({ orderId, requestId, amount, owner }: { orderId: string; requestId?: string; amount: number; owner: boolean }) {
  if (!owner) return <p className="text-xs text-muted">Chỉ tài khoản chủ ghi nhận hoàn tiền.</p>;
  return (
    <ActionForm action={adminRecordRefund} className="mt-2 flex flex-wrap items-end gap-2 text-xs" confirm="Ghi nhận đã chuyển tiền hoàn cho khách?">
      <input type="hidden" name="orderId" value={orderId} />
      {requestId && <input type="hidden" name="requestId" value={requestId} />}
      <label>
        Số tiền
        <input name="amount" defaultValue={amount} inputMode="numeric" className={`block w-28 ${input}`} />
      </label>
      <label>
        Cách hoàn
        <select name="method" className={`block ${input}`}>
          {Object.entries(REFUND_METHOD_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label>
        Mã giao dịch
        <input name="reference" required className={`block w-36 ${input}`} />
      </label>
      <label>
        Ghi chú
        <input name="note" className={`block w-40 ${input}`} />
      </label>
      <button className="rounded bg-green-700 px-2 py-1 text-white">Đã hoàn tiền</button>
    </ActionForm>
  );
}

async function Panel() {
  const admin = await requireAdmin();
  const owner = admin.role === "owner";
  const handle = can(admin, "requests");
  const [requests, moneyOrders] = await Promise.all([
    db().serviceRequest.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { order: { select: { id: true, code: true, status: true, totalAmount: true, contactName: true, contactPhone: true, accessToken: true, bookingCode: true } } },
    }),
    db().flightOrder.findMany({
      where: { status: { in: ["REFUND_NEEDED", "ISSUE_FAILED"] } },
      orderBy: { updatedAt: "asc" },
      include: { payments: { where: { status: "PAID" }, select: { amount: true, provider: true, providerTxnId: true } } },
    }),
  ]);
  const active = requests.filter((r) => ["OPEN", "QUOTED", "ACCEPTED"].includes(r.status));
  const closed = requests.filter((r) => !active.includes(r));

  return (
    <>
      <h2 className="mt-8 font-semibold">Đơn cần xử lý tiền ({moneyOrders.length})</h2>
      {moneyOrders.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Không có.</p>
      ) : (
        <ul className="mt-2 space-y-3 text-sm">
          {moneyOrders.map((o) => {
            const paid = o.payments.reduce((s, p) => s + p.amount, 0);
            return (
              <li key={o.id} className="rounded border border-black/10 p-3">
                <p>
                  <span className="font-mono">{o.code}</span> · {STATUS_LABEL[o.status]} · đã thu {vnd.format(paid)} · đã hoàn{" "}
                  {vnd.format(o.refundedAmount)}
                </p>
                <p className="text-xs text-muted">
                  {o.contactName} {o.contactPhone} ·{" "}
                  {o.payments.map((p) => `${p.provider} ${p.providerTxnId ?? ""}`).join(", ")}
                </p>
                {o.lastError && <p className="text-xs text-red-700">{o.lastError}</p>}
                {o.status === "ISSUE_FAILED" && owner && (
                  <div className="mt-2 flex gap-4 text-xs">
                    <ActionForm action={adminRetryIssue}>
                      <input type="hidden" name="orderId" value={o.id} />
                      <button className="underline">Thử xuất lại</button>
                    </ActionForm>
                    <ActionForm action={adminGiveUpIssue} confirm="Không xuất vé nữa, hủy chỗ và chuyển sang hoàn tiền?">
                      <input type="hidden" name="orderId" value={o.id} />
                      <button className="text-red-700 underline">Không xuất, chuyển hoàn tiền</button>
                    </ActionForm>
                  </div>
                )}
                {o.status === "REFUND_NEEDED" && <RefundForm orderId={o.id} amount={paid - o.refundedAmount} owner={owner} />}
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="mt-8 font-semibold">Yêu cầu đang mở ({active.length})</h2>
      {active.length === 0 && <p className="mt-2 text-sm text-muted">Không có.</p>}
      <ul className="mt-2 space-y-3 text-sm">
        {active.map((r) => {
          const refund = r.kind === "REFUND";
          return (
            <li key={r.id} className="rounded border border-black/10 p-3">
              <p>
                <strong>{KIND_LABEL[r.kind]}</strong> ·{" "}
                {r.order.accessToken ? (
                  <Link href={`/ve-may-bay/don/${r.order.code}?t=${encodeURIComponent(r.order.accessToken)}`} target="_blank" className="font-mono underline">
                    {r.order.code}
                  </Link>
                ) : (
                  <span className="font-mono">{r.order.code}</span>
                )}{" "}
                · PNR {r.order.bookingCode ?? "?"} · {vnd.format(r.order.totalAmount)} · {fmt.format(r.createdAt)} ·{" "}
                <span className="text-brand">{REQUEST_STATUS_LABEL[r.status]}</span>
              </p>
              <p className="text-xs text-muted">
                {r.order.contactName} {r.order.contactPhone}
              </p>
              <p className="mt-1 whitespace-pre-line">{r.customerNote}</p>
              {r.quoteAmount != null && (
                <p className="mt-1 text-xs">
                  Báo phí: {refund ? "khách nhận" : "khách trả"} {vnd.format(r.quoteAmount)} (hãng {vnd.format(r.airlineAmount ?? 0)}, phí hãng{" "}
                  {vnd.format(r.airlineFee ?? 0)}, phí DV {vnd.format(r.serviceFee ?? 0)}) bởi {r.handledBy}
                  {r.quoteExpiresAt && ` · hiệu lực tới ${fmt.format(r.quoteExpiresAt)}`}
                </p>
              )}

              {handle && (r.status === "OPEN" || r.status === "QUOTED") && r.kind !== "OTHER" && (
                <ActionForm action={adminQuote} className="mt-2 flex flex-wrap items-end gap-2 text-xs">
                  <input type="hidden" name="id" value={r.id} />
                  <label>
                    {refund ? "Hãng hoàn (trước phí)" : "Chênh lệch giá vé"}
                    <input name="airlineAmount" inputMode="numeric" required className={`block w-28 ${input}`} />
                  </label>
                  <label>
                    Phí hãng
                    <input name="airlineFee" inputMode="numeric" defaultValue={0} className={`block w-24 ${input}`} />
                  </label>
                  <label>
                    Phí dịch vụ
                    <input name="serviceFee" inputMode="numeric" defaultValue={0} className={`block w-24 ${input}`} />
                  </label>
                  <label>
                    Ghi chú cho khách
                    <input name="note" className={`block w-56 ${input}`} />
                  </label>
                  <button className="rounded bg-brand px-2 py-1 text-white">{r.status === "QUOTED" ? "Báo phí lại" : "Gửi báo phí"}</button>
                </ActionForm>
              )}

              {r.status === "ACCEPTED" && refund && (
                <RefundForm orderId={r.orderId} requestId={r.id} amount={r.quoteAmount ?? 0} owner={owner} />
              )}

              {handle && ((r.status === "ACCEPTED" && !refund) || r.kind === "OTHER") && (
                <ActionForm action={adminComplete} className="mt-2 flex items-end gap-2 text-xs">
                  <input type="hidden" name="id" value={r.id} />
                  <label>
                    Kết quả gửi khách (số vé mới, chuyến mới...)
                    <input name="note" required className={`block w-96 ${input}`} />
                  </label>
                  <button className="rounded bg-green-700 px-2 py-1 text-white">Hoàn tất</button>
                </ActionForm>
              )}

              {handle && (
              <ActionForm action={adminReject} className="mt-2 flex items-end gap-2 text-xs">
                <input type="hidden" name="id" value={r.id} />
                <label>
                  Lý do từ chối
                  <input name="note" required className={`block w-72 ${input}`} />
                </label>
                <button className="text-red-700 underline">Từ chối</button>
              </ActionForm>
              )}
            </li>
          );
        })}
      </ul>

      <h2 className="mt-8 font-semibold">Đã đóng gần đây</h2>
      <table className="mt-2 w-full text-left text-sm">
        <tbody>
          {closed.slice(0, 50).map((r) => (
            <tr key={r.id} className="border-t border-black/10">
              <td className="py-1 font-mono">{r.order.code}</td>
              <td>{KIND_LABEL[r.kind]}</td>
              <td>{REQUEST_STATUS_LABEL[r.status]}</td>
              <td>{r.quoteAmount != null ? vnd.format(r.quoteAmount) : ""}</td>
              <td className="max-w-md truncate text-muted">{r.resultNote ?? ""}</td>
              <td>{r.closedAt ? fmt.format(r.closedAt) : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
