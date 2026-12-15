import type { Prisma } from "@/generated/prisma/client";
import { ORDER_STATUS } from "@/lib/booking/orders";

/** Bộ lọc danh sách đơn quản trị, đọc từ URL để chia sẻ link và xuất CSV cùng điều kiện. */
export type OrderFilter = {
  /** Ngày tạo đơn theo giờ Việt Nam, YYYY-MM-DD. */
  from: string | null;
  to: string | null;
  status: string | null;
  /** Mã hãng bán chặng đầu, ví dụ VJ. */
  airline: string | null;
  /** Mã đơn, PNR, số vé, SĐT, email hoặc tên người liên hệ. */
  q: string | null;
  /** Gồm cả đơn nội bộ và dữ liệu mẫu. */
  all: boolean;
  page: number;
};

export const PAGE_SIZE = 50;
export const EXPORT_MAX = 10_000;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = new Set<string>(Object.values(ORDER_STATUS));

type Params = Record<string, string | string[] | undefined>;
const one = (sp: Params, k: string) => {
  const v = sp[k];
  return (Array.isArray(v) ? v[0] : v)?.trim() || null;
};

export function parseOrderFilter(sp: Params): OrderFilter {
  const from = one(sp, "tu");
  const to = one(sp, "den");
  const status = one(sp, "tt");
  const airline = one(sp, "hang")?.toUpperCase() ?? null;
  const page = Number(one(sp, "trang") ?? "1");
  return {
    from: from && DAY.test(from) ? from : null,
    to: to && DAY.test(to) ? to : null,
    status: status && STATUSES.has(status) ? status : null,
    airline: airline && /^[A-Z0-9]{2}$/.test(airline) ? airline : null,
    q: one(sp, "q")?.slice(0, 80) ?? null,
    all: one(sp, "tatca") === "1",
    page: Number.isInteger(page) && page > 0 && page < 10_000 ? page : 1,
  };
}

/** Chuỗi truy vấn của bộ lọc (bỏ trang), cho link xuất CSV và phân trang. */
export function filterQuery(f: OrderFilter, extra: Record<string, string | number> = {}): string {
  const p = new URLSearchParams();
  if (f.from) p.set("tu", f.from);
  if (f.to) p.set("den", f.to);
  if (f.status) p.set("tt", f.status);
  if (f.airline) p.set("hang", f.airline);
  if (f.q) p.set("q", f.q);
  if (f.all) p.set("tatca", "1");
  for (const [k, v] of Object.entries(extra)) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

export function orderWhere(f: OrderFilter): Prisma.FlightOrderWhereInput {
  const and: Prisma.FlightOrderWhereInput[] = [];
  const createdAt: Prisma.DateTimeFilter = {};
  if (f.from) createdAt.gte = new Date(`${f.from}T00:00:00+07:00`);
  if (f.to) createdAt.lte = new Date(`${f.to}T23:59:59.999+07:00`);
  if (f.from || f.to) and.push({ createdAt });
  if (f.status) and.push({ status: f.status });
  if (f.airline) and.push({ itinerary: { path: ["journeys", "0", "carriers", "0"], equals: f.airline } });
  if (!f.all) and.push({ isInternal: false, mode: "live" });
  if (f.q) {
    const q = f.q;
    const digits = q.replace(/\D/g, "");
    const or: Prisma.FlightOrderWhereInput[] = [
      { code: { equals: q.toUpperCase() } },
      { bookingCode: { equals: q.toUpperCase() } },
      { contactEmail: { contains: q, mode: "insensitive" } },
      { contactName: { contains: q, mode: "insensitive" } },
      // Số vé nằm trong JSON tickets: tìm theo chuỗi.
      { tickets: { string_contains: q } },
    ];
    if (digits.length >= 6) {
      // SĐT lưu dạng 0912345678; khách hay gõ +84 hoặc có dấu cách.
      const local = digits.startsWith("84") ? `0${digits.slice(2)}` : digits;
      or.push({ contactPhone: { contains: local } });
    }
    and.push({ OR: or });
  }
  return and.length ? { AND: and } : {};
}

/** Một ô CSV: bọc ngoặc kép, chặn công thức Excel (=, +, -, @ ở đầu). */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function csvLine(cells: unknown[]): string {
  return cells.map(csvCell).join(",");
}
