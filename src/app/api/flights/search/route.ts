import { connection } from "next/server";
import { flagOn } from "@/lib/flag-store";
import { FLAGS } from "@/lib/flags";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { searchFlights, TripotaError } from "@/lib/tripota";
import { searchInput } from "@/lib/tripota/types";
import { recordSearch } from "@/lib/ops/stats";

const allow = createRateLimiter(20, 60_000);

export async function POST(request: Request) {
  await connection();

  if (!(await flagOn(FLAGS.flightSearch))) {
    return Response.json({ error: "Tính năng tìm chuyến đang tạm đóng." }, { status: 503 });
  }
  if (!allow(clientIp(request.headers))) {
    return Response.json({ error: "Bạn tìm quá nhanh, vui lòng đợi một phút." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = searchInput.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" }, { status: 400 });
  }

  try {
    const result = await searchFlights(parsed.data);
    const q = parsed.data;
    await recordSearch(q.from, q.to, result.offers.length > 0, { roundTrip: !!q.returnDate, pax: q.adt + q.chd + q.inf });
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    if (err instanceof TripotaError) {
      const status = err.httpStatus === null ? 400 : 502;
      return Response.json({ error: err.message }, { status });
    }
    console.error("[flights/search]", err);
    return Response.json({ error: "Không tìm được chuyến, vui lòng thử lại." }, { status: 500 });
  }
}
