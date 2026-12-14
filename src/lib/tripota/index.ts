import { db } from "@/lib/db";
import { assertDateWindow, describeError, TripotaClient, TripotaError } from "./client";
import { mockSearch } from "./mock";
import { normalizeSearch } from "./normalize";
import { SYSTEMS, type FlightOffer, type SearchInput } from "./types";

export { TripotaError } from "./client";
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

  const offers: FlightOffer[] = [];
  const errors: SearchResult["errors"] = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") offers.push(...normalizeSearch(r.value));
    else {
      console.warn(`[tripota] ${systems[i]} lỗi: ${describeError(r.reason)}`);
      errors.push({ system: systems[i], message: publicMessage(r.reason) });
    }
  });
  offers.sort((a, b) => a.priceAdt - b.priceAdt);

  if (errors.length === systems.length) {
    const first = settled[0] as PromiseRejectedResult;
    throw first.reason instanceof TripotaError ? first.reason : new TripotaError(errors[0].message, null, 502);
  }

  const value = { mode, offers, errors };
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

/** Chỉ dùng trong test. */
export function _resetTripotaForTests() {
  cache.clear();
  client = null;
}
