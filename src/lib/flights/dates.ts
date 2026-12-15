/**
 * Ngày cho ô tìm chuyến: làm việc với chuỗi "YYYY-MM-DD" (ngày theo lịch, không múi giờ)
 * để tránh lệch ngày khi trình duyệt ở múi giờ khác Việt Nam.
 */

const WEEKDAY_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const WEEKDAY_LONG = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

function parts(iso: string): [number, number, number] {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return [y, m, d];
}

/** Thứ trong tuần, 0 = Chủ nhật. */
export function weekday(iso: string): number {
  const [y, m, d] = parts(iso);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function toIso(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function addDays(iso: string, n: number): string {
  const [y, m, d] = parts(iso);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return toIso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** "T5, 24/12": cách hiển thị ngày trên ô tìm và thanh tóm tắt. */
export function shortDate(iso: string): string {
  const [, m, d] = parts(iso);
  return `${WEEKDAY_SHORT[weekday(iso)]}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

/** "Thứ Năm, 24 tháng 12 năm 2026": nhãn cho trình đọc màn hình. */
export function longDate(iso: string): string {
  const [y, m, d] = parts(iso);
  return `${WEEKDAY_LONG[weekday(iso)]}, ${d} tháng ${m} năm ${y}`;
}

export function monthOf(iso: string): [number, number] {
  const [y, m] = parts(iso);
  return [y, m];
}

export function addMonths(y: number, m: number, n: number): [number, number] {
  const i = y * 12 + (m - 1) + n;
  return [Math.floor(i / 12), (i % 12) + 1];
}

export const WEEK_HEADER = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

/**
 * Lưới một tháng, tuần bắt đầu từ thứ Hai như lịch Việt Nam.
 * Trả mảng các tuần; ô của tháng khác là null.
 */
export function monthGrid(y: number, m: number): (string | null)[][] {
  const lead = (weekday(toIso(y, m, 1)) + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++) cells.push(toIso(y, m, d));
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/**
 * Chọn ngày trên một lịch cho cả chiều đi và về.
 * `editing` là ô khách đang sửa; trả ngày mới và ô sửa tiếp (null = chọn xong).
 */
export function pickDate(
  state: { depart: string; ret: string; roundTrip: boolean; editing: "depart" | "return" },
  day: string,
): { depart: string; ret: string; next: "depart" | "return" | null } {
  if (!state.roundTrip) return { depart: day, ret: "", next: null };
  if (state.editing === "depart") {
    // Ngày đi mới: giữ ngày về nếu vẫn hợp lệ, không thì chọn lại.
    const ret = state.ret && state.ret >= day ? state.ret : "";
    return { depart: day, ret, next: "return" };
  }
  if (day < state.depart) return { depart: day, ret: "", next: "return" };
  return { depart: state.depart, ret: day, next: null };
}
