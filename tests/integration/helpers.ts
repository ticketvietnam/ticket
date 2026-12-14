import { createHold } from "@/lib/booking/orders";
import { db } from "@/lib/db";
import { checkOffer, searchFlights } from "@/lib/tripota";
import { searchInput } from "@/lib/tripota/types";

let day = 10;

/** Tạo một đơn đã giữ chỗ trên dữ liệu mẫu (đi qua tìm → kiểm giá → giữ chỗ thật của code). */
export async function heldOrder(email = "khach@vidu.vn") {
  // Mỗi lần một ngày khác để không dính bộ nhớ đệm tìm kiếm.
  const input = searchInput.parse({ from: "HAN", to: "SGN", departDate: `2027-03-${String(day++).padStart(2, "0")}` });
  const res = await searchFlights(input);
  const offer = res.offers.find((o) => o.totalPrice > 0)!;
  const entry = await checkOffer(offer.id);
  const r = await createHold(
    entry,
    { name: "Nguyen Van An", email, phone: "0912345678" },
    [{ type: "ADT", gender: "M", surname: "NGUYEN", givenName: "VAN AN" }],
    false,
  );
  if (!r.ok) throw new Error(r.error);
  return { ...(await db().flightOrder.findUniqueOrThrow({ where: { code: r.code } })), token: r.token };
}
