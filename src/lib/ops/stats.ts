import { db } from "@/lib/db";

/** Ngày theo giờ Việt Nam dạng YYYY-MM-DD. */
export function vnDay(d: Date): string {
  return new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

/** Đếm một lượt tìm chuyến (gọi sau khi tìm xong; lỗi chỉ ghi log). */
export async function recordSearch(
  from: string,
  to: string,
  found: boolean,
  opts: { roundTrip?: boolean; pax?: number } = {},
  now = new Date(),
): Promise<void> {
  const day = vnDay(now);
  const route = `${from.toUpperCase()}-${to.toUpperCase()}`.slice(0, 7);
  const rt = opts.roundTrip ? 1 : 0;
  const pax = Math.max(1, Math.min(20, opts.pax ?? 1));
  try {
    await db().$executeRaw`
      INSERT INTO "SearchDaily" ("day", "route", "count", "found", "roundTrip", "pax")
      VALUES (${day}::date, ${route}, 1, ${found ? 1 : 0}, ${rt}, ${pax})
      ON CONFLICT ("day", "route")
      DO UPDATE SET "count" = "SearchDaily"."count" + 1, "found" = "SearchDaily"."found" + EXCLUDED."found",
        "roundTrip" = "SearchDaily"."roundTrip" + EXCLUDED."roundTrip", "pax" = "SearchDaily"."pax" + EXCLUDED."pax"`;
  } catch (err) {
    console.error("[stats] không đếm được lượt tìm", err);
  }
}

export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];
/** Khoảng chọn tay dài nhất (ngày), để truy vấn và biểu đồ không phình. */
export const MAX_RANGE_DAYS = 366;

/** Khoảng thống kê theo ngày giờ Việt Nam: [since, until). */
export type StatsRange = { from: string; to: string; days: number; since: Date; until: Date; preset: RangeDays | null };

const DAY_MS = 86_400_000;
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** Khoảng từ ngày đến ngày (giờ VN, gồm cả hai đầu). */
export function dayRange(from: string, to: string, preset: RangeDays | null = null): StatsRange {
  const since = new Date(`${from}T00:00:00+07:00`);
  const until = new Date(Date.parse(`${to}T00:00:00+07:00`) + DAY_MS);
  return { from, to, days: Math.round((until.getTime() - since.getTime()) / DAY_MS), since, until, preset };
}

/** Khoảng (days) ngày gần nhất, tính cả hôm nay. */
export function lastDays(days: RangeDays, now = new Date()): StatsRange {
  const today = vnDay(now);
  return dayRange(vnDay(new Date(Date.parse(`${today}T12:00:00+07:00`) - (days - 1) * DAY_MS)), today, days);
}

/** Đọc ?tu=&den= (ưu tiên) hoặc ?d=7|30|90 từ URL; sai hoặc quá dài thì về 30 ngày. */
export function parseRange(sp: Record<string, string | string[] | undefined>, now = new Date()): StatsRange {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]);
  const tu = one("tu");
  const den = one("den") || vnDay(now);
  if (isDay(tu) && isDay(den) && tu <= den) {
    const r = dayRange(tu, den);
    if (r.days <= MAX_RANGE_DAYS) return r;
  }
  const d = Number(one("d"));
  return lastDays((RANGES as readonly number[]).includes(d) ? (d as RangeDays) : 30, now);
}

/** Mốc bắt đầu: 00:00 giờ Việt Nam của (days - 1) ngày trước. */
export function rangeStart(days: number, now = new Date()): Date {
  const today = vnDay(now);
  return new Date(Date.parse(`${today}T00:00:00+07:00`) - (days - 1) * DAY_MS);
}

export type DayPoint = { day: string; orders: number; paid: number; revenue: number; searches: number };

export type Dashboard = {
  range: StatsRange;
  revenue: number;
  refunded: number;
  paidOrders: number;
  /** Phí dịch vụ (lãi gộp) của các đơn thanh toán trong kỳ. */
  serviceFee: number;
  orders: number;
  issued: number;
  searches: number;
  searchesFound: number;
  avgOrder: number;
  statuses: { status: string; count: number }[];
  providers: { provider: string; count: number; amount: number }[];
  topRoutes: { route: string; orders: number; revenue: number }[];
  topSearched: { route: string; count: number }[];
  series: DayPoint[];
};

export function rate(part: number, whole: number): string {
  if (!whole) return "–";
  return `${((part / whole) * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;
}

/**
 * Số liệu cho /quan-tri/so-lieu. Doanh thu = tiền đã thu (thanh toán PAID trong kỳ), trừ hoàn tiền
 * trong kỳ ra "thực thu". Đơn nội bộ (thử nghiệm) bị loại trừ khi includeInternal = false.
 */
export async function loadDashboard(range: StatsRange, includeInternal = false): Promise<Dashboard> {
  const { since, until, days } = range;
  const within = { gte: since, lt: until };
  const internal = includeInternal ? [true, false] : [false];
  const notInternal = includeInternal ? {} : { isInternal: false };
  const orderWhere = { createdAt: within, ...notInternal };

  const [fees, paid, refunds, statusRows, providerRows, searchRows, routeRows, dailyOrders, dailyPaid] = await Promise.all([
    db().flightOrder.aggregate({ where: { paidAt: within, ...notInternal }, _sum: { serviceFee: true } }),
    db().payment.aggregate({
      where: { status: "PAID", paidAt: within, order: notInternal },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    db().refund.aggregate({ where: { createdAt: within, order: notInternal }, _sum: { amount: true } }),
    db().flightOrder.groupBy({ by: ["status"], where: orderWhere, _count: { _all: true } }),
    db().payment.groupBy({
      by: ["provider"],
      where: { status: "PAID", paidAt: within, order: notInternal },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    db().searchDaily.findMany({ where: { day: { gte: new Date(range.from), lte: new Date(range.to) } } }),
    db().$queryRaw<{ route: string; orders: bigint; revenue: bigint | null }[]>`
      SELECT (itinerary->'journeys'->0->>'from') || '-' || (itinerary->'journeys'->0->>'to') AS route,
             count(*) AS orders, sum("paidAmount") AS revenue
      FROM "FlightOrder"
      WHERE "createdAt" >= ${since} AND "createdAt" < ${until} AND "isInternal" = ANY(${internal})
      GROUP BY 1 ORDER BY 2 DESC, 3 DESC NULLS LAST LIMIT 8`,
    db().$queryRaw<{ day: string; n: bigint }[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS day, count(*) AS n
      FROM "FlightOrder" WHERE "createdAt" >= ${since} AND "createdAt" < ${until} AND "isInternal" = ANY(${internal}) GROUP BY 1`,
    db().$queryRaw<{ day: string; n: bigint; amount: bigint }[]>`
      SELECT to_char((p."paidAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS day,
             count(*) AS n, sum(p.amount) AS amount
      FROM "Payment" p JOIN "FlightOrder" o ON o.id = p."orderId"
      WHERE p.status = 'PAID' AND p."paidAt" >= ${since} AND p."paidAt" < ${until} AND o."isInternal" = ANY(${internal}) GROUP BY 1`,
  ]);

  const statuses = statusRows.map((r) => ({ status: r.status, count: r._count._all })).sort((a, b) => b.count - a.count);
  const orders = statuses.reduce((s, r) => s + r.count, 0);
  const issued = statuses.filter((r) => r.status === "ISSUED").reduce((s, r) => s + r.count, 0);
  const revenue = paid._sum.amount ?? 0;
  const paidOrders = paid._count._all;

  const searchByDay = new Map<string, number>();
  const searchByRoute = new Map<string, number>();
  let searches = 0;
  let searchesFound = 0;
  for (const r of searchRows) {
    const d = r.day.toISOString().slice(0, 10);
    searchByDay.set(d, (searchByDay.get(d) ?? 0) + r.count);
    searchByRoute.set(r.route, (searchByRoute.get(r.route) ?? 0) + r.count);
    searches += r.count;
    searchesFound += r.found;
  }

  const ordersByDay = new Map(dailyOrders.map((r) => [r.day, Number(r.n)]));
  const paidByDay = new Map(dailyPaid.map((r) => [r.day, { n: Number(r.n), amount: Number(r.amount) }]));
  const series: DayPoint[] = [];
  for (let i = 0; i < days; i++) {
    const day = vnDay(new Date(since.getTime() + i * DAY_MS + 3_600_000));
    series.push({
      day,
      orders: ordersByDay.get(day) ?? 0,
      paid: paidByDay.get(day)?.n ?? 0,
      revenue: paidByDay.get(day)?.amount ?? 0,
      searches: searchByDay.get(day) ?? 0,
    });
  }

  return {
    range,
    revenue,
    refunded: refunds._sum.amount ?? 0,
    paidOrders,
    serviceFee: fees._sum.serviceFee ?? 0,
    orders,
    issued,
    searches,
    searchesFound,
    avgOrder: paidOrders ? Math.round(revenue / paidOrders) : 0,
    statuses,
    providers: providerRows
      .map((r) => ({ provider: r.provider, count: r._count._all, amount: r._sum.amount ?? 0 }))
      .sort((a, b) => b.amount - a.amount),
    topRoutes: routeRows.map((r) => ({ route: r.route ?? "?", orders: Number(r.orders), revenue: Number(r.revenue ?? 0) })),
    topSearched: [...searchByRoute.entries()]
      .map(([route, count]) => ({ route, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    series,
  };
}
