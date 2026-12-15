import Link from "next/link";
import { dmy, hhmm, vnd } from "@/components/flights/format";
import { PrintButton } from "@/components/flights/PrintButton";
import type { PassengerInput } from "@/lib/booking/passengers";
import { airlineName, checkinUrl } from "@/lib/flights/airlines";
import { airportLabel } from "@/lib/flights/airports";
import type { BusinessInfo } from "@/lib/site/business";
import type { FlightOffer, Ticket } from "@/lib/tripota/types";

export type ETicketOrder = {
  code: string;
  bookingCode: string | null;
  status: string;
  issuedAt: Date | null;
  totalAmount: number;
  itinerary: unknown;
  passengers: unknown;
  tickets: unknown;
};

const PAX: Record<string, string> = { ADT: "Người lớn", CHD: "Trẻ em", INF: "Em bé" };
const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

/**
 * Mặt vé điện tử để in hoặc lưu PDF (trình duyệt: In → Lưu thành PDF). Bố cục riêng của ticketvietnam,
 * chỉ dùng dữ liệu đơn; giá chỉ hiện khi showPrice (khách mua hộ người khác thường muốn ẩn).
 */
export function ETicket(props: { order: ETicketOrder; business: BusinessInfo; showPrice: boolean; toggleHref: string; backHref: string }) {
  const { order, business, showPrice } = props;
  const offer = order.itinerary as FlightOffer;
  const pax = (Array.isArray(order.passengers) ? order.passengers : []) as PassengerInput[];
  const tickets = (Array.isArray(order.tickets) ? order.tickets : []) as Ticket[];
  const brand = business.brandName || "ticketvietnam";
  const rows = pax.map((p, i) => {
    const t = tickets.find((x) => x.surname === p.surname && x.givenName === p.givenName) ?? tickets[i];
    return { name: `${p.surname} ${p.givenName}`, type: PAX[p.type] ?? p.type, ticket: t?.ticketNumber ?? "" };
  });
  const carriers = [...new Set(offer.journeys.map((j) => j.carriers[0]).filter(Boolean))];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 text-sm print:max-w-none print:p-0">
      <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
        <Link href={props.backHref} className="underline">← Về đơn</Link>
        <Link href={props.toggleHref} className="underline">{showPrice ? "Ẩn giá trên vé" : "Hiện giá trên vé"}</Link>
        <PrintButton />
        <span className="text-xs text-muted">Muốn file PDF: bấm In rồi chọn “Lưu thành PDF”.</span>
      </div>

      <article className="rounded-lg border border-black/15 p-6 print:rounded-none print:border-0" data-testid="eticket">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-black/10 pb-4">
          <div>
            <div className="text-lg font-semibold">{brand}</div>
            <div className="text-xs text-muted">
              {[business.phone && `Hotline ${business.phone}`, business.email].filter(Boolean).join(" · ")}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs uppercase tracking-wide text-muted">Vé điện tử · E-ticket</div>
            <div className="text-xs text-muted">Mã đặt chỗ (PNR)</div>
            <div className="font-mono text-3xl font-bold tracking-widest">{order.bookingCode ?? "—"}</div>
          </div>
        </header>

        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-3">
          <div><dt className="text-xs text-muted">Mã đơn</dt><dd className="font-mono">{order.code}</dd></div>
          <div><dt className="text-xs text-muted">Ngày xuất vé</dt><dd>{order.issuedAt ? fmt.format(order.issuedAt) : "—"}</dd></div>
          {showPrice && <div><dt className="text-xs text-muted">Tổng tiền</dt><dd className="font-semibold">{vnd.format(order.totalAmount)}</dd></div>}
        </dl>

        <h2 className="mt-5 font-semibold">Hành khách</h2>
        <table className="mt-1 w-full">
          <thead className="text-left text-xs text-muted">
            <tr><th className="py-1">Họ tên</th><th>Loại</th><th>Số vé</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-black/10">
                <td className="py-1 font-medium">{r.name}</td>
                <td>{r.type}</td>
                <td className="font-mono">{r.ticket || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2 className="mt-5 font-semibold">Chuyến bay</h2>
        {offer.journeys.map((j) => (
          <section key={j.leg} className="mt-2 break-inside-avoid rounded border border-black/10 p-3">
            <div className="flex flex-wrap justify-between gap-2 text-xs text-muted">
              <span>{j.leg === 2 ? "Chiều về" : "Chiều đi"} · {airlineName(j.carriers[0] ?? "")} · chuyến {j.flightNumbers.join(", ")}</span>
              <span>Hạng {j.fareClass ?? "?"}{j.stops ? ` · ${j.stops} điểm dừng` : " · bay thẳng"}</span>
            </div>
            <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <div>
                <div className="text-2xl font-semibold">{hhmm(j.departAt)}</div>
                <div>{dmy(j.departAt)}</div>
                <div className="text-muted">{airportLabel(j.from)}</div>
              </div>
              <div className="text-muted">→</div>
              <div className="text-right">
                <div className="text-2xl font-semibold">{hhmm(j.arriveAt)}</div>
                <div>{dmy(j.arriveAt)}</div>
                <div className="text-muted">{airportLabel(j.to)}</div>
              </div>
            </div>
            <div className="mt-2 text-xs">
              Hành lý xách tay: {j.handBaggage ?? "theo quy định hãng"} · Ký gửi: {j.freeBaggage ?? "không có"}
            </div>
          </section>
        ))}

        <h2 className="mt-5 font-semibold">Lưu ý</h2>
        <ul className="mt-1 list-inside list-disc text-xs">
          <li>Giờ trên vé là giờ địa phương tại sân bay. Mang giấy tờ tùy thân (CCCD, hộ chiếu) khớp với tên trên vé.</li>
          <li>Có mặt tại sân bay trước giờ bay ít nhất 90 phút (nội địa) hoặc 3 giờ (quốc tế); quầy thủ tục thường đóng 40–60 phút trước giờ bay.</li>
          {carriers.map((c) => {
            const url = checkinUrl(c);
            return (
              <li key={c}>
                Làm thủ tục trực tuyến {airlineName(c)}: {url ? <a href={url} className="underline">{url}</a> : "trên website hoặc ứng dụng của hãng"} (thường mở 24 giờ trước giờ bay).
              </li>
            );
          })}
        </ul>

        <footer className="mt-6 border-t border-black/10 pt-3 text-xs text-muted">
          {[business.legalName, business.taxCode && `MST ${business.taxCode}`, business.address].filter(Boolean).join(" · ") || brand}
        </footer>
      </article>
    </div>
  );
}
