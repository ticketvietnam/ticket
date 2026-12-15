import type { Metadata } from "next";
import { Suspense } from "react";
import { SiloShell } from "@/components/SiloShell";
import { journeyLine, vnd } from "@/components/flights/format";
import { PayButtons } from "@/components/flights/PayButtons";
import { hashAccess, STATUS_LABEL } from "@/lib/booking/orders";
import { PROVIDER_LABEL, providersFor } from "@/lib/payments";
import type { Ticket } from "@/lib/tripota/types";
import type { PassengerInput } from "@/lib/booking/passengers";
import { db } from "@/lib/db";
import { fareConditions } from "@/lib/flights/results";
import { AfterSales, CancelHold } from "./AfterSales";
import { InvoiceSection } from "./Invoice";
import type { FlightOffer } from "@/lib/tripota/types";

export const metadata: Metadata = { title: "Đơn vé máy bay", robots: { index: false } };

/** Còn hơn 20 phút giữ chỗ thì còn cho thanh toán (khớp createPayment). */
function payable(holdExpiresAt: Date | null): boolean {
  return !holdExpiresAt || holdExpiresAt.getTime() - new Date().getTime() > 20 * 60_000;
}

const PAY_MESSAGE: Record<string, string> = {
  success: "Thanh toán thành công. Hệ thống đang ghi nhận và xuất vé.",
  pending: "Đang chờ ngân hàng xác nhận chuyển khoản. Tải lại trang sau ít phút.",
  failed: "Thanh toán không thành công. Chỗ vẫn được giữ, bạn có thể thử lại.",
  cancelled: "Bạn đã hủy thanh toán. Chỗ vẫn được giữ tới hạn.",
  invalid: "Không xác minh được kết quả trả về từ cổng thanh toán. Tải lại trang sau ít phút.",
};

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

export default function OrderPage(props: PageProps<"/ve-may-bay/don/[code]">) {
  return (
    <SiloShell slug="ve-may-bay">
      <Suspense fallback={<p className="text-muted">Đang tải đơn...</p>}>
        <Order {...props} />
      </Suspense>
    </SiloShell>
  );
}

async function Order({ params, searchParams }: PageProps<"/ve-may-bay/don/[code]">) {
  const { code } = await params;
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t : "";
  const payResult = typeof sp.pay === "string" ? sp.pay : null;
  const order = await db().flightOrder.findUnique({ where: { code } });
  // Không có mã truy cập đúng thì báo như không tồn tại, để không dò được đơn.
  if (!order || !token || hashAccess(token) !== order.accessHash) {
    return <p className="text-muted">Không tìm thấy đơn. Kiểm tra lại đường link trong email.</p>;
  }
  const offer = order.itinerary as unknown as FlightOffer;
  const pax = order.passengers as unknown as PassengerInput[];
  const tickets = (order.tickets ?? []) as unknown as Ticket[];
  const canPay = order.status === "HELD" && payable(order.holdExpiresAt);
  const providers = canPay ? await providersFor(order) : [];

  return (
    <>
      <h1 className="text-2xl font-semibold">Đơn {order.code}</h1>
      <p className="mt-1 text-muted">{STATUS_LABEL[order.status] ?? order.status}</p>
      <p className="mt-2 text-sm text-muted">Lưu lại đường link trang này để xem đơn sau.</p>
      {payResult && PAY_MESSAGE[payResult] && (
        <p className={`mt-3 rounded p-2 text-sm ${payResult === "success" ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800"}`}>
          {PAY_MESSAGE[payResult]}
        </p>
      )}
      {order.mode === "mock" && (
        <p className="mt-3 rounded bg-amber-50 p-2 text-sm text-amber-800">Đơn thử với dữ liệu mẫu, không có chỗ thật.</p>
      )}

      <section className="mt-6 rounded-lg border border-black/10 p-4 text-sm">
        {order.bookingCode && (
          <p>
            Mã đặt chỗ hãng: <span className="font-mono text-base font-semibold">{order.bookingCode}</span>
          </p>
        )}
        {order.status === "HELD" && order.holdExpiresAt && (
          <p className="mt-1">
            Giữ chỗ tới: <strong>{fmt.format(order.holdExpiresAt)}</strong>. Chưa thanh toán thì chỗ tự hủy trước hạn
            này.
          </p>
        )}
        {order.status === "HOLD_FAILED" && (
          <p className="mt-1 text-red-700">Hãng không giữ được chỗ cho lựa chọn này. Vui lòng tìm và chọn chuyến khác.</p>
        )}
        <div className="mt-3">
          {offer.journeys.map((j) => (
            <p key={j.leg}>{journeyLine(j)}</p>
          ))}
        </div>
        {(order.status === "HELD" || order.status === "ISSUED") && (
          <details className="mt-3" open={order.status === "HELD"}>
            <summary className="cursor-pointer font-medium">Điều kiện vé</summary>
            {offer.journeys.map((j) => (
              <ul key={j.leg} className="mt-1 list-inside list-disc text-muted">
                <li className="list-none font-medium text-foreground">{j.leg === 2 ? "Chiều về" : "Chiều đi"}</li>
                {fareConditions(j).map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            ))}
          </details>
        )}
        <p className="mt-3 text-lg font-semibold text-brand">Tổng: {vnd.format(order.totalAmount)}</p>
        {canPay &&
          (providers.length ? (
            <PayButtons
              code={order.code}
              token={token}
              providers={providers.map((p) => ({ id: p, label: PROVIDER_LABEL[p] }))}
            />
          ) : (
            <p className="mt-2 text-sm text-muted">Thanh toán trực tuyến chưa mở.</p>
          ))}
        {order.status === "HELD" && <CancelHold code={order.code} token={token} />}
        {(order.status === "PAID" || order.status === "ISSUING") && (
          <p className="mt-2 text-sm">Đã nhận thanh toán. Vé thường được xuất trong vài phút, tải lại trang để xem số vé.</p>
        )}
        {tickets.length > 0 && (
          <div className="mt-3">
            <h2 className="font-semibold">Số vé</h2>
            <ul className="mt-1">
              {tickets.map((tk, i) => (
                <li key={i} className="font-mono">
                  {tk.ticketNumber} {tk.surname ? `· ${tk.surname} ${tk.givenName ?? ""}` : ""}
                </li>
              ))}
            </ul>
            {order.status === "ISSUED" && (
              <a href={`/ve-may-bay/don/${order.code}/mat-ve?t=${encodeURIComponent(token)}`} className="mt-2 inline-block rounded border border-brand px-3 py-1 text-brand">
                Xem và in vé điện tử
              </a>
            )}
          </div>
        )}
      </section>

      <section className="mt-4 rounded-lg border border-black/10 p-4 text-sm">
        <h2 className="font-semibold">Hành khách</h2>
        <ul className="mt-2 list-inside list-decimal">
          {pax.map((p, i) => (
            <li key={i}>
              {p.surname} {p.givenName} ({p.type === "ADT" ? "người lớn" : p.type === "CHD" ? "trẻ em" : "em bé"})
            </li>
          ))}
        </ul>
        <p className="mt-2 text-muted">Liên hệ: {order.contactName} · {order.contactEmail} · {order.contactPhone}</p>
      </section>

      <InvoiceSection order={order} token={token} />
      <AfterSales order={order} token={token} />
    </>
  );
}
