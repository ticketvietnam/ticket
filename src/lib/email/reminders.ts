import { db } from "@/lib/db";
import { airportLabel } from "@/lib/flights/airports";
import type { FlightOffer } from "@/lib/tripota/types";
import { enqueueNoticeEmail } from "./outbox";
import { checkinLines } from "./templates";

/**
 * Nhắc khách trước giờ bay: mỗi chặng của đơn đã xuất vé một email (khóa remind:leg<n>),
 * khi giờ cất cánh còn từ REMIND_MIN_H đến REMIND_MAX_H giờ. Worker chạy 30 phút một lần nên khoảng
 * rộng hơn 24 giờ một chút để không lỡ; quá gần giờ bay thì bỏ (email đến muộn vô ích).
 * Giờ cất cánh là giờ sân bay đi, so với giờ Việt Nam (chênh vài giờ với chặng về từ nước ngoài là chấp nhận được).
 */
export const REMIND_MIN_H = 3;
export const REMIND_MAX_H = 26;

const localVN = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 19);

export async function queueDepartureReminders(now = new Date()): Promise<number> {
  const from = localVN(new Date(now.getTime() + REMIND_MIN_H * 3_600_000));
  const to = localVN(new Date(now.getTime() + REMIND_MAX_H * 3_600_000));
  const due = await db().$queryRaw<{ id: string; leg: number }[]>`
    SELECT o.id, (j->>'leg')::int AS leg
    FROM "FlightOrder" o, jsonb_array_elements(o.itinerary->'journeys') j
    WHERE o.status = 'ISSUED' AND j->>'departAt' >= ${from} AND j->>'departAt' <= ${to}
      AND NOT EXISTS (SELECT 1 FROM "EmailOutbox" e WHERE e."orderId" = o.id AND e.kind = 'remind:leg' || (j->>'leg'))`;
  let queued = 0;
  for (const d of due) {
    const order = await db().flightOrder.findUnique({ where: { id: d.id } });
    if (!order) continue;
    const offer = order.itinerary as unknown as FlightOffer;
    const j = offer.journeys.find((x) => x.leg === d.leg);
    if (!j) continue;
    const day = `${j.departAt.slice(8, 10)}/${j.departAt.slice(5, 7)}`;
    await enqueueNoticeEmail(
      db(),
      order.id,
      `remind:leg${d.leg}`,
      {
        subject: `Nhắc chuyến bay ${j.flightNumbers.join(", ")} lúc ${j.departAt.slice(11, 16)} ngày ${day}${order.bookingCode ? ` (mã đặt chỗ ${order.bookingCode})` : ""}`,
        intro: `Chuyến bay của bạn sắp khởi hành. Vui lòng làm thủ tục trực tuyến nếu hãng cho phép và có mặt tại sân bay sớm.`,
        lines: [
          {
            title: "Chuyến bay",
            items: [
              `${j.flightNumbers.join(", ")}: ${j.departAt.slice(11, 16)} ngày ${day}, ${airportLabel(j.from)} → ${airportLabel(j.to)} (giờ địa phương)`,
              `Hành lý xách tay ${j.handBaggage ?? "theo quy định hãng"}, ký gửi ${j.freeBaggage ?? "không có"}`,
            ],
          },
          { title: "Làm thủ tục trực tuyến", items: checkinLines({ itinerary: { journeys: [j] } }) },
          {
            title: "Lưu ý",
            items: [
              "Mang giấy tờ tùy thân (CCCD, hộ chiếu) khớp với tên trên vé.",
              "Có mặt tại sân bay trước giờ bay ít nhất 90 phút (nội địa) hoặc 3 giờ (quốc tế).",
            ],
          },
        ],
      },
      { eticket: true },
    );
    queued++;
  }
  return queued;
}
