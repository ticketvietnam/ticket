import type { FlightOffer, Ticket } from "@/lib/tripota/types";

export type EmailKind = "hold" | "paid" | "issued" | "refund";

export type OrderForEmail = {
  code: string;
  bookingCode: string | null;
  holdExpiresAt: Date | null;
  totalAmount: number;
  contactName: string;
  itinerary: unknown;
  passengers: unknown;
  tickets: unknown;
};

export type RenderedEmail = { subject: string; html: string; text: string };

const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 });
const when = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function dmy(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

function journeys(order: OrderForEmail): string[] {
  const offer = order.itinerary as FlightOffer;
  return (offer?.journeys ?? []).map(
    (j) =>
      `${j.leg === 2 ? "Chiều về" : "Chiều đi"} ${dmy(j.departAt)}: ${j.departAt.slice(11, 16)} ${j.from} → ${j.arriveAt.slice(11, 16)} ${j.to}, chuyến ${j.flightNumbers.join(", ")}, hạng ${j.fareClass ?? "?"}, xách tay ${j.handBaggage ?? "?"}, ký gửi ${j.freeBaggage ?? "không có"}`,
  );
}

function passengers(order: OrderForEmail): string[] {
  const list = (order.passengers ?? []) as { surname: string; givenName: string; type: string }[];
  const label: Record<string, string> = { ADT: "người lớn", CHD: "trẻ em", INF: "em bé" };
  return list.map((p) => `${p.surname} ${p.givenName} (${label[p.type] ?? p.type})`);
}

function tickets(order: OrderForEmail): string[] {
  return ((order.tickets ?? []) as Ticket[])
    .filter((t) => t.ticketNumber)
    .map((t) => `${t.ticketNumber}${t.surname ? ` · ${t.surname} ${t.givenName ?? ""}`.trimEnd() : ""}`);
}

function block(title: string, lines: string[]): { html: string; text: string } {
  if (!lines.length) return { html: "", text: "" };
  return {
    html: `<h3 style="margin:16px 0 4px;font-size:15px">${escapeHtml(title)}</h3><ul style="margin:0;padding-left:18px">${lines
      .map((l) => `<li>${escapeHtml(l)}</li>`)
      .join("")}</ul>`,
    text: `\n${title}:\n${lines.map((l) => `- ${l}`).join("\n")}\n`,
  };
}

/** Dựng email cho một bước của đơn. link = trang đơn kèm mã truy cập (có thể không có). */
export function renderOrderEmail(kind: EmailKind, order: OrderForEmail, link: string | null): RenderedEmail {
  const hello = `Chào ${order.contactName},`;
  const intro: Record<EmailKind, string> = {
    hold: `Chúng tôi đã giữ chỗ cho đơn ${order.code}. Vé chỉ được xuất sau khi thanh toán${
      order.holdExpiresAt ? `, trước ${when.format(order.holdExpiresAt)}; quá hạn chỗ sẽ tự hủy` : ""
    }.`,
    paid: `Chúng tôi đã nhận ${vnd.format(order.totalAmount)} cho đơn ${order.code}. Vé điện tử sẽ được gửi trong email tiếp theo.`,
    issued: `Vé của đơn ${order.code} đã được xuất. Vui lòng mang giấy tờ tùy thân khớp với tên trên vé và có mặt tại sân bay sớm theo quy định của hãng.`,
    refund: `Chúng tôi đã nhận thanh toán cho đơn ${order.code} nhưng chỗ giữ đã bị hủy trước khi xuất vé. Chúng tôi sẽ liên hệ để hoàn tiền.`,
  };
  const subject: Record<EmailKind, string> = {
    hold: `Đã giữ chỗ đơn ${order.code}, vui lòng thanh toán`,
    paid: `Đã nhận thanh toán đơn ${order.code}`,
    issued: `Vé điện tử đơn ${order.code}${order.bookingCode ? ` (mã đặt chỗ ${order.bookingCode})` : ""}`,
    refund: `Đơn ${order.code}: chỗ đã hủy, chờ hoàn tiền`,
  };

  const parts = [
    block("Mã đặt chỗ", order.bookingCode ? [order.bookingCode] : []),
    block("Số vé", kind === "issued" ? tickets(order) : []),
    block("Chuyến bay", journeys(order)),
    block("Hành khách", passengers(order)),
    block("Tổng tiền", [vnd.format(order.totalAmount)]),
  ];
  const cta = link
    ? {
        html: `<p style="margin:20px 0"><a href="${escapeHtml(link)}" style="background:#0b63ce;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">${
          kind === "hold" ? "Xem đơn và thanh toán" : "Xem đơn"
        }</a></p>`,
        text: `\nXem đơn: ${link}\n`,
      }
    : { html: "", text: "" };

  const html = `<!doctype html><html lang="vi"><body style="font-family:Arial,sans-serif;color:#171717;max-width:560px;margin:auto;padding:16px">
<p>${escapeHtml(hello)}</p><p>${escapeHtml(intro[kind])}</p>${parts.map((p) => p.html).join("")}${cta.html}
<p style="color:#6b7280;font-size:12px;margin-top:24px">Email tự động từ ticketvietnam.</p>
</body></html>`;
  const text = `${hello}\n\n${intro[kind]}\n${parts.map((p) => p.text).join("")}${cta.text}\n-- ticketvietnam`;
  return { subject: subject[kind], html, text };
}

export type Notice = { subject: string; intro: string; lines?: { title: string; items: string[] }[]; cta?: string };

/** Email thông báo chung (yêu cầu đổi/hoàn, hoàn tiền...), cùng khung với email đơn. */
export function renderNoticeEmail(order: Pick<OrderForEmail, "contactName">, notice: Notice, link: string | null): RenderedEmail {
  const hello = `Chào ${order.contactName},`;
  const parts = (notice.lines ?? []).map((l) => block(l.title, l.items));
  const label = notice.cta ?? "Xem đơn";
  const cta = link
    ? {
        html: `<p style="margin:20px 0"><a href="${escapeHtml(link)}" style="background:#0b63ce;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">${escapeHtml(label)}</a></p>`,
        text: `\n${label}: ${link}\n`,
      }
    : { html: "", text: "" };
  const html = `<!doctype html><html lang="vi"><body style="font-family:Arial,sans-serif;color:#171717;max-width:560px;margin:auto;padding:16px">
<p>${escapeHtml(hello)}</p><p>${escapeHtml(notice.intro)}</p>${parts.map((p) => p.html).join("")}${cta.html}
<p style="color:#6b7280;font-size:12px;margin-top:24px">Email tự động từ ticketvietnam.</p>
</body></html>`;
  const text = `${hello}\n\n${notice.intro}\n${parts.map((p) => p.text).join("")}${cta.text}\n-- ticketvietnam`;
  return { subject: notice.subject, html, text };
}
