import { searchInput, type SearchInput } from "@/lib/tripota/types";
import type { SortKey } from "./results";

/**
 * Điều kiện tìm chuyến trên URL, để chia sẻ link, bấm quay lại không mất kết quả:
 *   /ve-may-bay?tu=HAN&den=SGN&di=2026-12-20&ve=2026-12-25&nl=1&te=0&eb=0&sx=price
 */
export type SearchQuery = SearchInput & { sort?: SortKey };

const SORTS: SortKey[] = ["price", "depart", "duration"];

export function toQueryString(q: SearchQuery): string {
  const p = new URLSearchParams();
  p.set("tu", q.from.toUpperCase());
  p.set("den", q.to.toUpperCase());
  p.set("di", q.departDate);
  if (q.returnDate) p.set("ve", q.returnDate);
  p.set("nl", String(q.adt));
  if (q.chd) p.set("te", String(q.chd));
  if (q.inf) p.set("eb", String(q.inf));
  if (q.sort && q.sort !== "price") p.set("sx", q.sort);
  return p.toString();
}

const int = (v: string | null, d: number) => (v && /^\d+$/.test(v) ? Number(v) : d);

/** Đọc điều kiện từ URL; thiếu hoặc sai thì null (trang hiện form trống). */
export function fromSearchParams(p: URLSearchParams): SearchQuery | null {
  if (!p.get("tu") || !p.get("den") || !p.get("di")) return null;
  const parsed = searchInput.safeParse({
    from: p.get("tu")!.toUpperCase(),
    to: p.get("den")!.toUpperCase(),
    departDate: p.get("di"),
    returnDate: p.get("ve") || undefined,
    adt: int(p.get("nl"), 1),
    chd: int(p.get("te"), 0),
    inf: int(p.get("eb"), 0),
  });
  if (!parsed.success) return null;
  const sx = p.get("sx") as SortKey | null;
  return { ...parsed.data, sort: sx && SORTS.includes(sx) ? sx : "price" };
}

/** Khóa so sánh hai lần tìm (bỏ qua cách sắp xếp). */
export function searchKey(q: SearchInput): string {
  return toQueryString({ ...q, sort: undefined });
}

// ---- Tìm kiếm gần đây (localStorage của trình duyệt) ----

export const RECENT_KEY = "tvn.recentSearches";
export const RECENT_MAX = 5;

/** Thêm lần tìm mới lên đầu, bỏ trùng tuyến + ngày, giữ tối đa 5. */
export function pushRecent(list: string[], q: SearchInput): string[] {
  const key = searchKey(q);
  return [key, ...list.filter((k) => k !== key)].slice(0, RECENT_MAX);
}

/** Lọc danh sách đã lưu: bỏ dòng hỏng và chuyến đã qua ngày. */
export function validRecent(raw: unknown, today: string): SearchInput[] {
  if (!Array.isArray(raw)) return [];
  const out: SearchInput[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const q = fromSearchParams(new URLSearchParams(item));
    if (q && (!today || q.departDate >= today)) out.push(q);
  }
  return out.slice(0, RECENT_MAX);
}
