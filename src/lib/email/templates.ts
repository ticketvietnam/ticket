import { airlineName, checkinUrl } from "@/lib/flights/airlines";
import type { FlightOffer, Ticket } from "@/lib/tripota/types";
import { DEFAULT_FOOTER, NO_LAYOUT, type EmailLayout } from "./layout";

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

function button(link: string, label: string) {
  return {
    html: `<p style="margin:20px 0"><a href="${escapeHtml(link)}" style="background:#0b63ce;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">${escapeHtml(label)}</a></p>`,
    text: `\n${label}: ${link}\n`,
  };
}

const paragraphs = (s: string, style = "") =>
  s
    .split(/\n{2,}/)
    .map((p) => `<p${style ? ` style="${style}"` : ""}>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");

/** Khung chung: đầu email (nếu có), lời chào, nội dung, chân email (mặc định một dòng tự động). */
function shell(layout: EmailLayout, hello: string, intro: string, body: { html: string; text: string }[]): { html: string; text: string } {
  const footer = layout.footer || DEFAULT_FOOTER;
  const head = layout.header
    ? `<div style="border-bottom:1px solid #e5e7eb;padding-bottom:8px;margin-bottom:12px;font-weight:600">${paragraphs(layout.header, "margin:0")}</div>`
    : "";
  const html = `<!doctype html><html lang="vi"><body style="font-family:Arial,sans-serif;color:#171717;max-width:560px;margin:auto;padding:16px">
${head}<p>${escapeHtml(hello)}</p><p>${escapeHtml(intro)}</p>${body.map((p) => p.html).join("")}
<div style="color:#6b7280;font-size:12px;margin-top:24px;border-top:1px solid #e5e7eb;padding-top:8px">${paragraphs(footer, "margin:4px 0")}</div>
</body></html>`;
  const text = `${layout.header ? `${layout.header}\n\n` : ""}${hello}\n\n${intro}\n${body.map((p) => p.text).join("")}\n-- \n${footer}`;
  return { html, text };
}

/** Link làm thủ tục trực tuyến theo hãng của từng chặng (không trùng). */
export function checkinLines(order: Pick<OrderForEmail, "itinerary">): string[] {
  const offer = order.itinerary as FlightOffer;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const j of offer?.journeys ?? []) {
    const code = j.carriers?.[0];
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const url = checkinUrl(code);
    out.push(url ? `${airlineName(code)}: ${url}` : `${airlineName(code)}: làm thủ tục trên website hoặc ứng dụng của hãng`);
  }
  return out;
}

export type EmailExtras = { layout?: EmailLayout; eticketLink?: string | null };

/** Dựng email cho một bước của đơn. link = trang đơn kèm mã truy cập (có thể không có). */
export function renderOrderEmail(kind: EmailKind, order: OrderForEmail, link: string | null, extras: EmailExtras = {}): RenderedEmail {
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
  if (kind === "issued") parts.push(block("Làm thủ tục trực tuyến (thường mở 24 giờ trước giờ bay)", checkinLines(order)));
  const ctas = [
    ...(kind === "issued" && extras.eticketLink ? [button(extras.eticketLink, "Xem và in vé điện tử")] : []),
    ...(link ? [button(link, kind === "hold" ? "Xem đơn và thanh toán" : "Xem đơn")] : []),
  ];
  const { html, text } = shell(extras.layout ?? NO_LAYOUT, hello, intro[kind], [...parts, ...ctas]);
  return { subject: subject[kind], html, text };
}

export type Notice = { subject: string; intro: string; lines?: { title: string; items: string[] }[]; cta?: string };

/** Email thông báo chung (yêu cầu đổi/hoàn, hoàn tiền...), cùng khung với email đơn. */
export function renderNoticeEmail(
  order: Pick<OrderForEmail, "contactName">,
  notice: Notice,
  link: string | null,
  extras: EmailExtras = {},
): RenderedEmail {
  const hello = `Chào ${order.contactName},`;
  const parts = (notice.lines ?? []).map((l) => block(l.title, l.items));
  const ctas = [
    ...(extras.eticketLink ? [button(extras.eticketLink, "Xem và in vé điện tử")] : []),
    ...(link ? [button(link, notice.cta ?? "Xem đơn")] : []),
  ];
  const { html, text } = shell(extras.layout ?? NO_LAYOUT, hello, notice.intro, [...parts, ...ctas]);
  return { subject: notice.subject, html, text };
}
