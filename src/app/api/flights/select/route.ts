import { connection } from "next/server";
import { z } from "zod";
import { flagOn } from "@/lib/flag-store";
import { FLAGS } from "@/lib/flags";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { checkOffer, publicMessage, saleOffer, saleTotal, TripotaError } from "@/lib/tripota";

const allow = createRateLimiter(20, 60_000);
const body = z.object({ offerId: z.string().min(8).max(40) });

/** Kiểm tra lại giá một lựa chọn (Tripota select) trước khi khách nhập hành khách. */
export async function POST(request: Request) {
  await connection();
  if (!(await flagOn(FLAGS.flightSearch))) {
    return Response.json({ error: "Tính năng đặt vé đang tạm đóng." }, { status: 503 });
  }
  if (!allow(clientIp(request.headers))) {
    return Response.json({ error: "Thao tác quá nhanh, vui lòng đợi một phút." }, { status: 429 });
  }
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Thiếu lựa chọn chuyến bay." }, { status: 400 });

  try {
    const entry = await checkOffer(parsed.data.offerId);
    const offer = saleOffer(entry);
    const total = saleTotal(entry);
    return Response.json(
      {
        offer,
        total,
        priceChanged: total !== offer.totalPrice,
        isDomestic: entry.isDomestic ?? true,
        pax: { adt: entry.input.adt, chd: entry.input.chd, inf: entry.input.inf },
        departDate: entry.input.departDate,
        holdOpen: await flagOn(FLAGS.tripotaBook),
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (err) {
    const status = err instanceof TripotaError && err.code === "OFFER_EXPIRED" ? 410 : 502;
    return Response.json({ error: publicMessage(err) }, { status });
  }
}
