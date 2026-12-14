import { describe, expect, it } from "vitest";
import { checkPassengers } from "@/lib/booking/passengers";
import { carrierFacets, EMPTY_FILTER, fareConditions, filterOffers, sortOffers } from "@/lib/flights/results";
import type { FlightOffer } from "@/lib/tripota/types";

const j = (o: Partial<FlightOffer["journeys"][number]>): FlightOffer["journeys"][number] => ({
  leg: 1, from: "HAN", to: "SGN", departAt: "2027-01-10T08:00:00", arriveAt: "2027-01-10T10:10:00", durationMin: 130, stops: 0,
  noRefund: false, carriers: ["VN"], flightNumbers: ["VN201"], fareClass: "Y", handBaggage: "7kg", freeBaggage: "23kg", minSeatAvl: 5, ...o,
});
const offer = (id: string, price: number, jo: Partial<FlightOffer["journeys"][number]>): FlightOffer => ({
  id, system: "1A", currency: "VND", priceAdt: price, totalPrice: price, journeys: [j(jo)],
});
const list = [
  offer("a", 1_500_000, { carriers: ["VN"], departAt: "2027-01-10T19:00:00", durationMin: 125 }),
  offer("b", 900_000, { carriers: ["VJ"], departAt: "2027-01-10T05:30:00", durationMin: 135 }),
  offer("c", 1_100_000, { carriers: ["QH"], departAt: "2027-01-10T09:00:00", stops: 1, durationMin: 240 }),
];

describe("lọc và sắp xếp kết quả", () => {
  it("sắp theo giá, giờ đi, thời gian bay", () => {
    expect(sortOffers(list, "price").map((o) => o.id)).toEqual(["b", "c", "a"]);
    expect(sortOffers(list, "depart").map((o) => o.id)).toEqual(["b", "c", "a"]);
    expect(sortOffers(list, "duration").map((o) => o.id)).toEqual(["a", "b", "c"]);
  });
  it("lọc hãng, bay thẳng, khung giờ", () => {
    expect(filterOffers(list, { ...EMPTY_FILTER, carriers: ["VN", "QH"] }).map((o) => o.id)).toEqual(["a", "c"]);
    expect(filterOffers(list, { ...EMPTY_FILTER, nonstop: true }).map((o) => o.id)).toEqual(["a", "b"]);
    expect(filterOffers(list, { ...EMPTY_FILTER, slots: ["dem", "toi"] }).map((o) => o.id)).toEqual(["a", "b"]);
  });
  it("hãng kèm giá thấp nhất", () => {
    expect(carrierFacets(list)[0]).toEqual({ code: "VJ", minPrice: 900_000, count: 1 });
  });
  it("điều kiện vé nêu rõ hoàn và hành lý", () => {
    expect(fareConditions(j({ noRefund: true, freeBaggage: null }))).toEqual(
      expect.arrayContaining(["Không được hoàn vé", "Hành lý ký gửi: không bao gồm"]),
    );
  });
});

describe("hộ chiếu khứ hồi", () => {
  it("phải còn hạn tới ngày về", () => {
    const p = [{ type: "ADT" as const, gender: "M" as const, surname: "A", givenName: "B", passport: { number: "C1", national: "VNM", expiryDate: "2027-01-15" } }];
    expect(checkPassengers(p, { adt: 1, chd: 0, inf: 0 }, "2027-01-10", true)).toEqual([]);
    expect(checkPassengers(p, { adt: 1, chd: 0, inf: 0 }, "2027-01-10", true, "2027-01-20")).toContain("Hành khách 1: hộ chiếu hết hạn trước ngày bay.");
  });
});
