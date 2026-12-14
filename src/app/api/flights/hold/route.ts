import { connection } from "next/server";
import { currentAdmin } from "@/lib/auth";
import { createHold, holdQuotaBlocker } from "@/lib/booking/orders";
import { checkPassengers, holdInput } from "@/lib/booking/passengers";
import { flagOn } from "@/lib/flag-store";
import { FLAGS } from "@/lib/flags";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { checkOffer, getOffer, publicMessage } from "@/lib/tripota";

// Giữ chỗ tốn tài nguyên của hãng: giới hạn chặt hơn tìm kiếm.
const allow = createRateLimiter(5, 10 * 60_000);

/** Giữ chỗ (Tripota book với autoIssue=false). Không xuất vé, không trừ tiền. */
export async function POST(request: Request) {
  await connection();
  if (!(await flagOn(FLAGS.flightSearch)) || !(await flagOn(FLAGS.tripotaBook))) {
    return Response.json({ error: "Tính năng giữ chỗ chưa mở." }, { status: 503 });
  }
  if (!allow(clientIp(request.headers))) {
    return Response.json({ error: "Bạn đã giữ chỗ nhiều lần, vui lòng thử lại sau ít phút." }, { status: 429 });
  }
  const parsed = holdInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return Response.json({ error: issue ? `${issue.path.join(".")}: ${issue.message}` : "Dữ liệu không hợp lệ" }, { status: 400 });
  }
  const { offerId, contact, passengers } = parsed.data;

  let entry = await getOffer(offerId);
  if (!entry) return Response.json({ error: "Kết quả tìm đã cũ, vui lòng tìm lại." }, { status: 410 });
  try {
    if (entry.checkedTotal === undefined) entry = await checkOffer(offerId);
  } catch (err) {
    return Response.json({ error: publicMessage(err) }, { status: 502 });
  }

  const problems = checkPassengers(passengers, entry.input, entry.input.departDate, entry.isDomestic === false);
  if (problems.length) return Response.json({ error: problems.join(" ") }, { status: 400 });

  const isInternal = (await currentAdmin()) !== null;
  if (!isInternal) {
    const blocked = await holdQuotaBlocker(contact.email, contact.phone);
    if (blocked) return Response.json({ error: blocked }, { status: 429 });
  }
  const result = await createHold(entry, contact, passengers, isInternal);
  if (!result.ok) {
    return Response.json({ error: result.error, code: result.code, token: result.token }, { status: 502 });
  }
  return Response.json({ code: result.code, token: result.token }, { headers: { "cache-control": "no-store" } });
}
