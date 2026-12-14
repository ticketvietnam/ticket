import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { vnd } from "@/components/flights/format";
import { allowedKinds, KIND_LABEL, REFUND_METHOD_LABEL, REQUEST_STATUS_LABEL } from "@/lib/booking/aftersales";
import { db } from "@/lib/db";
import { customerCancelHold, customerCancelRequest, customerCreateRequest, customerRespondQuote } from "./actions";

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

type Order = { id: string; code: string; status: string; refundedAmount: number };

function Hidden({ code, token, requestId }: { code: string; token: string; requestId?: string }) {
  return (
    <>
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="t" value={token} />
      {requestId && <input type="hidden" name="requestId" value={requestId} />}
    </>
  );
}

/** Khách tự hủy chỗ đang giữ. */
export function CancelHold({ code, token }: { code: string; token: string }) {
  return (
    <ActionForm action={customerCancelHold} className="mt-3" confirm="Hủy chỗ đang giữ? Thao tác này không hoàn tác được.">
      <Hidden code={code} token={token} />
      <button className="text-sm text-red-700 underline">Hủy chỗ giữ</button>
    </ActionForm>
  );
}

/** Yêu cầu đổi/hoàn vé, báo phí và các khoản đã hoàn của đơn. */
export async function AfterSales({ order, token }: { order: Order; token: string }) {
  const [requests, refunds] = await Promise.all([
    db().serviceRequest.findMany({ where: { orderId: order.id }, orderBy: { createdAt: "desc" } }),
    db().refund.findMany({ where: { orderId: order.id }, orderBy: { createdAt: "asc" } }),
  ]);
  const kinds = allowedKinds(order.status);
  const active = requests.find((r) => ["OPEN", "QUOTED", "ACCEPTED"].includes(r.status));
  if (!kinds.length && !requests.length && !refunds.length) return null;
  const now = new Date();

  return (
    <section className="mt-4 rounded-lg border border-black/10 p-4 text-sm">
      <h2 className="font-semibold">Đổi, hoàn vé và hỗ trợ</h2>

      {requests.map((r) => {
        const refund = r.kind === "REFUND";
        const quoteLive = r.status === "QUOTED" && (!r.quoteExpiresAt || r.quoteExpiresAt > now);
        return (
          <div key={r.id} className="mt-3 rounded border border-black/10 p-3">
            <p>
              <strong>{KIND_LABEL[r.kind] ?? r.kind}</strong> · {fmt.format(r.createdAt)} ·{" "}
              <span className={r.status === "DONE" ? "text-green-700" : r.status === "REJECTED" ? "text-red-700" : ""}>
                {REQUEST_STATUS_LABEL[r.status] ?? r.status}
              </span>
            </p>
            <p className="mt-1 whitespace-pre-line text-muted">{r.customerNote}</p>
            {r.quoteAmount != null && ["QUOTED", "ACCEPTED", "DONE"].includes(r.status) && (
              <div className="mt-2 rounded bg-black/5 p-2">
                {refund ? (
                  <>
                    <p>Hãng hoàn: {vnd.format(r.airlineAmount ?? 0)}</p>
                    <p>Phí hoàn của hãng: −{vnd.format(r.airlineFee ?? 0)}</p>
                    <p>Phí dịch vụ: −{vnd.format(r.serviceFee ?? 0)}</p>
                    <p className="font-semibold">Bạn nhận: {vnd.format(r.quoteAmount)}</p>
                  </>
                ) : (
                  <>
                    <p>Chênh lệch giá vé: {vnd.format(r.airlineAmount ?? 0)}</p>
                    <p>Phí của hãng: {vnd.format(r.airlineFee ?? 0)}</p>
                    <p>Phí dịch vụ: {vnd.format(r.serviceFee ?? 0)}</p>
                    <p className="font-semibold">Tổng phải trả: {vnd.format(r.quoteAmount)}</p>
                  </>
                )}
                {r.quoteNote && <p className="mt-1 whitespace-pre-line">{r.quoteNote}</p>}
                {r.status === "QUOTED" && r.quoteExpiresAt && (
                  <p className="mt-1 text-xs text-muted">
                    {quoteLive ? `Báo phí có hiệu lực tới ${fmt.format(r.quoteExpiresAt)}.` : "Báo phí đã hết hiệu lực."}
                  </p>
                )}
              </div>
            )}
            {r.resultNote && <p className="mt-2 whitespace-pre-line">Kết quả: {r.resultNote}</p>}
            <div className="mt-2 flex flex-wrap gap-4">
              {quoteLive && (
                <ActionForm
                  action={customerRespondQuote}
                  confirm={refund ? "Đồng ý hoàn vé? Sau khi hãng hoàn, vé không dùng được nữa." : "Đồng ý với mức phí này?"}
                >
                  <Hidden code={order.code} token={token} requestId={r.id} />
                  <input type="hidden" name="accept" value="true" />
                  <button className="rounded bg-brand px-3 py-1 text-white">Đồng ý</button>
                </ActionForm>
              )}
              {(r.status === "OPEN" || r.status === "QUOTED") && (
                <ActionForm action={customerCancelRequest}>
                  <Hidden code={order.code} token={token} requestId={r.id} />
                  <button className="underline">Hủy yêu cầu</button>
                </ActionForm>
              )}
            </div>
          </div>
        );
      })}

      {refunds.length > 0 && (
        <div className="mt-3">
          <h3 className="font-semibold">Đã hoàn tiền</h3>
          <ul className="mt-1">
            {refunds.map((f) => (
              <li key={f.id}>
                {fmt.format(f.createdAt)}: {vnd.format(f.amount)} · {REFUND_METHOD_LABEL[f.method] ?? f.method} · mã {f.reference}
              </li>
            ))}
          </ul>
        </div>
      )}

      {kinds.length > 0 && !active && (
        <ActionForm action={customerCreateRequest} className="mt-3 space-y-2">
          <Hidden code={order.code} token={token} />
          <label className="block">
            Loại yêu cầu
            <select name="kind" className="mt-1 block rounded border border-black/15 px-2 py-1">
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            Nội dung (chuyến/ngày muốn đổi, thông tin cần sửa...)
            <textarea name="note" required minLength={5} maxLength={1000} rows={3} className="mt-1 block w-full rounded border border-black/15 px-2 py-1" />
          </label>
          <button className="rounded bg-brand px-3 py-1 text-white">Gửi yêu cầu</button>
          <p className="text-xs text-muted">
            Phí đổi/hoàn theo điều kiện vé của hãng, được báo trước để bạn đồng ý. Xem{" "}
            <Link href="/chinh-sach-doi-hoan-ve" className="underline">
              chính sách đổi, hủy và hoàn vé
            </Link>
            .
          </p>
        </ActionForm>
      )}
    </section>
  );
}
