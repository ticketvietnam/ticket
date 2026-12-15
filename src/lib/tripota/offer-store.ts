import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { OfferFee } from "@/lib/pricing/fees";
import type { OfferSecret } from "./normalize";
import type { FlightOffer, SearchInput } from "./types";

/** Lựa chọn đã trả cho khách, giữ phía server để kiểm giá và giữ chỗ. */
export type StoredOffer = OfferSecret & {
  /** Giá nhập như Tripota trả về (chưa cộng phí dịch vụ). */
  offer: FlightOffer;
  /** Phí dịch vụ tính lúc tìm. Không có ở bản lưu trước khi có phí = 0. */
  fee?: OfferFee;
  input: SearchInput;
  mode: "live" | "mock";
  at: number;
  /** Giá đã kiểm tra lại bằng select. */
  checkedTotal?: number;
  isDomestic?: boolean;
};

/** Sống 20 phút kể từ lúc tìm. */
export const OFFER_TTL_MS = 20 * 60_000;

export interface OfferStore {
  saveMany(rows: { id: string; entry: StoredOffer }[]): Promise<void>;
  get(id: string, now?: number): Promise<StoredOffer | null>;
  patch(id: string, patch: Pick<StoredOffer, "checkedTotal" | "isDomestic">): Promise<void>;
  /** Xóa bản hết hạn, trả về số bản đã xóa. */
  purge(now?: number): Promise<number>;
}

const fresh = (entry: StoredOffer, now: number) => now - entry.at <= OFFER_TTL_MS;

/** Bản trong bộ nhớ: chỉ cho test và máy lập trình viên không có DATABASE_URL. */
export function memoryOfferStore(): OfferStore {
  const map = new Map<string, StoredOffer>();
  return {
    async saveMany(rows) {
      for (const r of rows) map.set(r.id, r.entry);
    },
    async get(id, now = Date.now()) {
      const e = map.get(id);
      return e && fresh(e, now) ? e : null;
    },
    async patch(id, patch) {
      const e = map.get(id);
      if (e) map.set(id, { ...e, ...patch });
    },
    async purge(now = Date.now()) {
      let n = 0;
      for (const [k, v] of map) {
        if (!fresh(v, now)) {
          map.delete(k);
          n++;
        }
      }
      return n;
    },
  };
}

/** Bản trong PostgreSQL: dùng trên server, không mất khi triển khai lại. */
export function dbOfferStore(): OfferStore {
  return {
    async saveMany(rows) {
      if (!rows.length) return;
      await db().flightOfferCache.createMany({
        data: rows.map((r) => ({
          id: r.id,
          data: r.entry as unknown as Prisma.InputJsonValue,
          expiresAt: new Date(r.entry.at + OFFER_TTL_MS),
        })),
      });
    },
    async get(id, now = Date.now()) {
      const row = await db().flightOfferCache.findUnique({ where: { id } });
      if (!row || row.expiresAt.getTime() < now) return null;
      return row.data as unknown as StoredOffer;
    },
    async patch(id, patch) {
      const row = await db().flightOfferCache.findUnique({ where: { id } });
      if (!row) return;
      const data = { ...(row.data as object), ...patch } as Prisma.InputJsonValue;
      await db().flightOfferCache.update({ where: { id }, data: { data } });
    },
    async purge(now = Date.now()) {
      const r = await db().flightOfferCache.deleteMany({ where: { expiresAt: { lt: new Date(now) } } });
      return r.count;
    },
  };
}

let store: OfferStore | null = null;

export function offerStore(): OfferStore {
  store ??= process.env.DATABASE_URL ? dbOfferStore() : memoryOfferStore();
  return store;
}

/** Chỉ dùng trong test. */
export function setOfferStore(s: OfferStore | null) {
  store = s;
}
