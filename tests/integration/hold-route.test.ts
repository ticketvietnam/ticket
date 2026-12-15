import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { searchFlights } from "@/lib/tripota";
import { searchInput } from "@/lib/tripota/types";

vi.mock("@/lib/auth", () => ({ currentAdmin: async () => null }));

const { POST: hold } = await import("@/app/api/flights/hold/route");
const { POST: select } = await import("@/app/api/flights/select/route");

let ip = 0;
const req = (url: string, body: unknown) =>
  new Request(`http://localhost${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": `10.0.0.${++ip}` },
    body: JSON.stringify(body),
  });

const contact = { name: "Nguyen Van An", email: "an@vidu.vn", phone: "0912345678" };
const adult = { type: "ADT", gender: "M", surname: "NGUYEN", givenName: "VAN AN" };

beforeEach(async () => {
  await db().featureFlag.createMany({ data: [{ key: "flight.search", enabled: true }, { key: "tripota.book", enabled: true }] });
});

describe("API giữ chỗ", () => {
  it("khứ hồi, trẻ em và em bé: giữ chỗ được, ghi lúc khách đồng ý điều khoản", async () => {
    const r = await searchFlights(searchInput.parse({ from: "HAN", to: "PQC", departDate: "2027-04-02", returnDate: "2027-04-06", adt: 1, chd: 1, inf: 1 }));
    const offer = r.offers[0];
    expect(offer.journeys).toHaveLength(2);
    const checked = await (await select(req("/api/flights/select", { offerId: offer.id }))).json();
    const res = await hold(
      req("/api/flights/hold", {
        offerId: offer.id,
        contact,
        acceptedTotal: checked.total,
        acceptTerms: true,
        passengers: [
          adult,
          { type: "CHD", gender: "F", surname: "NGUYEN", givenName: "THI BE", dateOfBirth: "2020-05-01" },
          { type: "INF", gender: "M", surname: "NGUYEN", givenName: "VAN NHO", dateOfBirth: "2026-03-01" },
        ],
      }),
    );
    expect(res.status).toBe(200);
    const { code } = await res.json();
    const o = await db().flightOrder.findUniqueOrThrow({ where: { code } });
    expect(o.status).toBe("HELD");
    expect(o.termsAcceptedAt).not.toBeNull();
    expect((o.passengers as unknown[]).length).toBe(3);
  });

  it("giá đổi: trả 409 kèm giá mới, khách đồng ý giá mới thì giữ được", async () => {
    const r = await searchFlights(searchInput.parse({ from: "HAN", to: "SGN", departDate: "2027-04-03" }));
    const offer = r.offers[0];
    const body = { offerId: offer.id, contact, passengers: [adult], acceptTerms: true, acceptedTotal: offer.totalPrice - 1000 };
    const res = await hold(req("/api/flights/hold", body));
    expect(res.status).toBe(409);
    const data = await res.json();
    expect(data.total).toBe(offer.totalPrice);
    expect((await hold(req("/api/flights/hold", { ...body, acceptedTotal: data.total }))).status).toBe(200);
  });

  it("chưa đồng ý điều khoản: 400, không tạo đơn", async () => {
    const r = await searchFlights(searchInput.parse({ from: "HAN", to: "DAD", departDate: "2027-04-04" }));
    const res = await hold(req("/api/flights/hold", { offerId: r.offers[0].id, contact, passengers: [adult], acceptedTotal: r.offers[0].totalPrice }));
    expect(res.status).toBe(400);
    expect(await db().flightOrder.count()).toBe(0);
  });
});

describe("phí dịch vụ trên đơn", () => {
  it("đơn lưu giá nhập, phí, giá bán; khách đồng ý đúng giá bán", async () => {
    await db().serviceFeeRule.create({ data: { name: "Nội địa", scope: "DOMESTIC", adt: 50_000, chd: 40_000, inf: 0, createdBy: "chu@vidu.vn" } });
    const r = await searchFlights(searchInput.parse({ from: "HAN", to: "DAD", departDate: "2027-04-08", returnDate: "2027-04-10" }));
    const offer = r.offers[0];
    const checked = await (await select(req("/api/flights/select", { offerId: offer.id }))).json();
    expect(checked.total).toBe(offer.totalPrice);
    expect(checked.offer.totalPrice).toBe(offer.totalPrice);
    const res = await hold(req("/api/flights/hold", { offerId: offer.id, contact, passengers: [adult], acceptTerms: true, acceptedTotal: checked.total }));
    expect(res.status).toBe(200);
    const o = await db().flightOrder.findUniqueOrThrow({ where: { code: (await res.json()).code } });
    expect(o.serviceFee).toBe(100_000);
    expect(o.totalAmount).toBe(o.netAmount! + 100_000);
    expect(o.totalAmount).toBe(offer.totalPrice);
    expect((o.itinerary as { totalPrice: number }).totalPrice).toBe(offer.totalPrice);
    expect(o.feeRule).toMatchObject({ name: "Nội địa", perPax: { adt: 100_000 } });
  });
});
