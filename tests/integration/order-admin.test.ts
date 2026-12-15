import { describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { orderWhere, parseOrderFilter } from "@/lib/admin/order-query";
import { heldOrder } from "./helpers";

const admin = { id: "a", email: "nv@vidu.vn", role: "admin" as const };
let who: typeof admin | null = admin;
vi.mock("@/lib/auth", () => ({ currentAdmin: async () => who }));
const { GET: exportCsv } = await import("@/app/quan-tri/don-hang/xuat-csv/route");

describe("danh sách đơn quản trị", () => {
  it("lọc theo mã đơn, PNR, SĐT, email; mặc định ẩn đơn dữ liệu mẫu", async () => {
    const a = await heldOrder("an@vidu.vn");
    await heldOrder("binh@vidu.vn");
    const count = (sp: Record<string, string>) => db().flightOrder.count({ where: orderWhere(parseOrderFilter(sp)) });
    expect(await count({})).toBe(0); // đơn test là dữ liệu mẫu
    expect(await count({ tatca: "1" })).toBe(2);
    expect(await count({ tatca: "1", q: a.code.toLowerCase() })).toBe(1);
    expect(await count({ tatca: "1", q: a.bookingCode! })).toBe(1);
    expect(await count({ tatca: "1", q: "AN@VIDU" })).toBe(1);
    expect(await count({ tatca: "1", q: "+84912345678" })).toBe(2);
    expect(await count({ tatca: "1", tt: "HELD" })).toBe(2);
    expect(await count({ tatca: "1", tt: "ISSUED" })).toBe(0);
    const carrier = (a.itinerary as { journeys: { carriers: string[] }[] }).journeys[0].carriers[0];
    expect(await count({ tatca: "1", hang: carrier })).toBeGreaterThanOrEqual(1);
    expect(await count({ tatca: "1", hang: "ZZ" })).toBe(0);
  });

  it("xuất CSV theo bộ lọc, có BOM, ghi nhật ký; chưa đăng nhập thì 401", async () => {
    const a = await heldOrder("an@vidu.vn");
    await heldOrder("binh@vidu.vn");
    const res = await exportCsv(new Request(`http://localhost/quan-tri/don-hang/xuat-csv?tatca=1&q=${a.code}`));
    expect(res.status).toBe(200);
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // BOM để Excel đọc đúng tiếng Việt
    const text = new TextDecoder().decode(bytes);
    const lines = text.trim().split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain(a.code);
    expect(await db().auditLog.count({ where: { action: "order.export" } })).toBe(1);
    who = null;
    expect((await exportCsv(new Request("http://localhost/quan-tri/don-hang/xuat-csv"))).status).toBe(401);
    who = admin;
  });
});
