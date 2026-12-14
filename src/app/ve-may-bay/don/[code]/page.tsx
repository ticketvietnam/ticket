import type { Metadata } from "next";
import { Suspense } from "react";
import { SiloShell } from "@/components/SiloShell";
import { journeyLine, vnd } from "@/components/flights/format";
import { hashAccess, STATUS_LABEL } from "@/lib/booking/orders";
import type { PassengerInput } from "@/lib/booking/passengers";
import { db } from "@/lib/db";
import type { FlightOffer } from "@/lib/tripota/types";

export const metadata: Metadata = { title: "Đơn vé máy bay", robots: { index: false } };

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
  const t = (await searchParams).t;
  const token = typeof t === "string" ? t : "";
  const order = await db().flightOrder.findUnique({ where: { code } });
  // Không có mã truy cập đúng thì báo như không tồn tại, để không dò được đơn.
  if (!order || !token || hashAccess(token) !== order.accessHash) {
    return <p className="text-muted">Không tìm thấy đơn. Kiểm tra lại đường link trong email.</p>;
  }
  const offer = order.itinerary as unknown as FlightOffer;
  const pax = order.passengers as unknown as PassengerInput[];

  return (
    <>
      <h1 className="text-2xl font-semibold">Đơn {order.code}</h1>
      <p className="mt-1 text-muted">{STATUS_LABEL[order.status] ?? order.status}</p>
      <p className="mt-2 text-sm text-muted">Lưu lại đường link trang này để xem đơn sau.</p>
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
            Giữ chỗ tới: <strong>{fmt.format(order.holdExpiresAt)}</strong>. Thanh toán trực tuyến chưa mở; chưa thanh
            toán thì chỗ tự hủy trước hạn này.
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
        <p className="mt-3 text-lg font-semibold text-brand">Tổng: {vnd.format(order.totalAmount)}</p>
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
    </>
  );
}
