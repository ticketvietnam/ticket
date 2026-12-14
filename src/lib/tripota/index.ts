import { db } from "@/lib/db";
import { assertDateWindow, describeError, parseTripotaTime, TripotaClient, TripotaError } from "./client";
import { randomBytes } from "node:crypto";
import { isDomesticRoute, MOCK_PRICE_CHANGE, mockHold, mockIssue, mockSearch, type MockScenario } from "./mock";
import { normalizeSearch, offerSecrets, type OfferSecret } from "./normalize";
import { SYSTEMS, type BookRequest, type FlightOffer, type SearchInput, type Ticket } from "./types";

export { parseTripotaTime, TripotaError } from "./client";
export type { FlightOffer, SearchInput } from "./types";

export type SearchResult = {
  mode: "live" | "mock";
  offers: FlightOffer[];
  /** Hệ nào lỗi (vẫn trả kết quả của hệ khác). */
  errors: { system: string; message: string }[];
  cached: boolean;
};

const CACHE_MS = 5 * 60_000;
const CACHE_MAX = 500;
const cache = new Map<string, { at: number; value: Omit<SearchResult, "cached"> }>();

let client: TripotaClient | null = null;

/** Lựa chọn đã trả cho khách, giữ phía server để đặt chỗ. Sống 20 phút. */
export type StoredOffer = OfferSecret & {
  offer: FlightOffer;
  input: SearchInput;
  mode: "live" | "mock";
  at: number;
  /** Giá đã kiểm tra lại bằng select. */
  checkedTotal?: number;
  isDomestic?: boolean;
};
const OFFER_TTL_MS = 20 * 60_000;
const offers = new Map<string, StoredOffer>();

function rememberOffer(entry: StoredOffer): string {
  const now = Date.now();
  if (offers.size > 5_000) for (const [k, v] of offers) if (now - v.at > OFFER_TTL_MS) offers.delete(k);
  const id = randomBytes(9).toString("base64url");
  offers.set(id, entry);
  return id;
}

export function getOffer(id: string): StoredOffer | null {
  const entry = offers.get(id);
  if (!entry || Date.now() - entry.at > OFFER_TTL_MS) return null;
  return entry;
}

/** Chế độ chạy: live khi có đủ TRIPOTA_* và không ép TRIPOTA_MODE=mock. */
export function tripotaMode(): "live" | "mock" {
  const e = process.env;
  if (e.TRIPOTA_MODE === "mock") return "mock";
  return e.TRIPOTA_BASE_URL && e.TRIPOTA_PARTNER_CODE && e.TRIPOTA_USERNAME && e.TRIPOTA_PASSWORD ? "live" : "mock";
}

export function configuredSystems(): string[] {
  const list = (process.env.TRIPOTA_SYSTEMS ?? "VJ,1A")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s): s is (typeof SYSTEMS)[number] => (SYSTEMS as readonly string[]).includes(s));
  return list.length ? list : ["VJ"];
}

function getClient(): TripotaClient {
  client ??= new TripotaClient({
    baseUrl: process.env.TRIPOTA_BASE_URL!,
    partnerCode: process.env.TRIPOTA_PARTNER_CODE!,
    userName: process.env.TRIPOTA_USERNAME!,
    password: process.env.TRIPOTA_PASSWORD!,
    log: async (entry) => {
      try {
        await db().tripotaCallLog.create({ data: entry });
      } catch (err) {
        console.error("[tripota] không ghi được nhật ký", err);
      }
    },
  });
  return client;
}

/**
 * Tìm chuyến trên mọi hệ đã cấu hình, song song, gộp và sắp theo giá.
 * Kết quả được nhớ 5 phút cho cùng một yêu cầu (tỉ lệ look-to-book 500:1).
 */
export async function searchFlights(input: SearchInput): Promise<SearchResult> {
  assertDateWindow(input.departDate);
  if (input.returnDate) assertDateWindow(input.returnDate);
  const mode = tripotaMode();
  const systems = configuredSystems();
  const key = JSON.stringify([mode, systems, input]);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return { ...hit.value, cached: true };

  const settled = await Promise.allSettled(
    systems.map(async (system) =>
      mode === "live" ? getClient().search(system, input) : mockSearch(system, input),
    ),
  );

  const found: FlightOffer[] = [];
  const errors: SearchResult["errors"] = [];
  const now = Date.now();
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") {
      const secrets = offerSecrets(r.value);
      for (const offer of normalizeSearch(r.value)) {
        const secret = secrets.get(offer.id);
        if (!secret) continue;
        const id = rememberOffer({ ...secret, offer, input, mode, at: now });
        found.push({ ...offer, id });
      }
    } else {
      console.warn(`[tripota] ${systems[i]} lỗi: ${describeError(r.reason)}`);
      errors.push({ system: systems[i], message: publicMessage(r.reason) });
    }
  });
  found.sort((a, b) => a.priceAdt - b.priceAdt);

  if (errors.length === systems.length) {
    const first = settled[0] as PromiseRejectedResult;
    throw first.reason instanceof TripotaError ? first.reason : new TripotaError(errors[0].message, null, 502);
  }

  const value = { mode, offers: found, errors };
  if (errors.length === 0) {
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
    cache.set(key, { at: Date.now(), value });
  }
  return { ...value, cached: false };
}

function publicMessage(err: unknown): string {
  if (err instanceof TripotaError) return err.message;
  if (err instanceof Error && err.name === "TimeoutError") return "Hệ thống hãng phản hồi chậm, vui lòng thử lại";
  return "Không kết nối được hệ thống đặt chỗ";
}

/** Kiểm tra lại giá trước khi khách nhập hành khách. */
export async function checkOffer(id: string): Promise<StoredOffer> {
  const entry = getOffer(id);
  if (!entry) throw new TripotaError("Kết quả tìm đã cũ, vui lòng tìm lại.", "OFFER_EXPIRED", null);
  if (entry.mode === "mock") {
    const changed = entry.flightValues.includes("mock:doi-gia");
    entry.checkedTotal = entry.offer.totalPrice + (changed ? MOCK_PRICE_CHANGE : 0);
    entry.isDomestic = isDomesticRoute(entry.input.from, entry.input.to);
    return entry;
  }
  const res = await getClient().select(entry.system, entry.flightValues, entry.validatingCarrier);
  entry.checkedTotal = res.totalPrice ?? res.fareDatas?.[0]?.totalPrice ?? entry.offer.totalPrice;
  entry.isDomestic = res.fareDatas?.[0]?.isDomestic ?? undefined;
  return entry;
}

export type HoldResult = { bookingCode: string; totalAmount: number; expiresAt: Date | null };

/** Giữ chỗ (book autoIssue=false). Không bao giờ xuất vé. */
export async function holdOffer(
  entry: StoredOffer,
  req: Omit<BookRequest, "system" | "flightValues">,
  scenario: MockScenario | null = null,
): Promise<HoldResult> {
  if (entry.mode === "mock") {
    const r = mockHold(entry.checkedTotal ?? entry.offer.totalPrice, new Date(), scenario);
    return { bookingCode: r.bookingCode, totalAmount: r.totalAmount, expiresAt: parseTripotaTime(r.expirationDate) };
  }
  const r = await getClient().hold({ ...req, system: entry.system, flightValues: entry.flightValues });
  return {
    bookingCode: r.bookingCode!,
    totalAmount: Math.round(r.totalAmount ?? entry.checkedTotal ?? entry.offer.totalPrice),
    expiresAt: parseTripotaTime(r.expirationDate) ?? parseTripotaTime(r.timePurchase),
  };
}

export async function retrieveBooking(mode: string, system: string, bookingCode: string, scenario: MockScenario | null = null) {
  if (mode === "mock") {
    // Kịch bản "xuất vé chưa rõ": hãng thực ra đã xuất, để thử nút Kiểm tra.
    if (scenario === "xuatve-chuaro") return { bookingStatus: "TICKETED", expiresAt: null as Date | null, tickets: mockIssue(null) as Ticket[] };
    return { bookingStatus: "OK", expiresAt: null as Date | null, tickets: [] as Ticket[] };
  }
  const r = await getClient().retrieve(system, bookingCode);
  return {
    bookingStatus: r.bookingStatus ?? null,
    expiresAt: parseTripotaTime(r.expirationDate),
    tickets: (r.tickets ?? []) as Ticket[],
  };
}

/** Xuất vé (trừ tiền). Chỉ gọi qua issueOrder(). */
export async function issueBooking(
  mode: string,
  system: string,
  bookingCode: string,
  scenario: MockScenario | null = null,
  passengers?: { surname?: string; givenName?: string }[],
): Promise<Ticket[]> {
  if (mode === "mock") return mockIssue(scenario, passengers) as Ticket[];
  const r = await getClient().issueTicket(system, bookingCode);
  return (r.tickets ?? []) as Ticket[];
}

export async function cancelBooking(mode: string, system: string, bookingCode: string): Promise<void> {
  if (mode === "mock") return;
  await getClient().cancelBooking(system, bookingCode);
}

export { publicMessage };

/** Chỉ dùng trong test. */
export function _resetTripotaForTests() {
  cache.clear();
  offers.clear();
  client = null;
}
