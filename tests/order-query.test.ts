import { describe, expect, it } from "vitest";
import { csvCell, filterQuery, orderWhere, parseOrderFilter } from "@/lib/admin/order-query";

describe("bộ lọc danh sách đơn", () => {
  it("bỏ giá trị lạ, giữ giá trị hợp lệ", () => {
    const f = parseOrderFilter({ tu: "2026-12-01", den: "12/12/2026", tt: "XYZ", hang: "vj", q: " TVNABC ", trang: "-3" });
    expect(f).toMatchObject({ from: "2026-12-01", to: null, status: null, airline: "VJ", q: "TVNABC", page: 1, all: false });
  });
  it("link giữ bộ lọc, không mang trang cũ", () => {
    const f = parseOrderFilter({ tt: "ISSUED", q: "0912", trang: "3", tatca: "1" });
    expect(filterQuery(f)).toBe("?tt=ISSUED&q=0912&tatca=1");
    expect(filterQuery(f, { trang: 2 })).toBe("?tt=ISSUED&q=0912&tatca=1&trang=2");
  });
  it("mặc định bỏ đơn nội bộ và dữ liệu mẫu; ngày theo giờ Việt Nam", () => {
    const w = orderWhere(parseOrderFilter({ tu: "2026-12-01" }));
    expect(JSON.stringify(w)).toContain('"isInternal":false');
    expect(JSON.stringify(w)).toContain("2026-11-30T17:00:00.000Z");
  });
  it("tìm SĐT gõ dạng +84", () => {
    const w = JSON.stringify(orderWhere(parseOrderFilter({ q: "+84 912 345 678" })));
    expect(w).toContain('"contactPhone":{"contains":"0912345678"}');
  });
});

describe("ô CSV", () => {
  it("bọc ngoặc kép và chặn công thức Excel", () => {
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell("=HYPERLINK(1)")).toBe(`"'=HYPERLINK(1)"`);
    expect(csvCell(null)).toBe('""');
    expect(csvCell(12000)).toBe('"12000"');
  });
});
