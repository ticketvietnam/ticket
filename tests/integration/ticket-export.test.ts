import { describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { heldOrder } from "./helpers";

const admin = { id: "a", email: "kt@vidu.vn", role: "admin" as const };
vi.mock("@/lib/auth", () => ({ currentAdmin: async () => admin }));
const { GET: exportCsv } = await import("@/app/quan-tri/ve-xuat/xuat-csv/route");
const { loadTickets } = await import("@/app/quan-tri/ve-xuat/data");

describe("vé đã xuất", () => {
  it("chỉ lấy đơn đã xuất có vé, lọc ngày xuất, xuất CSV có nhật ký", async () => {
    const a = await heldOrder("an@vidu.vn");
    await heldOrder("binh@vidu.vn"); // chưa xuất
    await db().flightOrder.update({
      where: { id: a.id },
      data: {
        status: "ISSUED",
        issuedAt: new Date("2026-12-10T03:00:00Z"),
        tickets: [{ surname: "NGUYEN", givenName: "VAN AN", ticketNumber: "7382199999991", passengerType: "ADT" }],
      },
    });
    expect((await loadTickets({})).rows).toHaveLength(0); // đơn test là dữ liệu mẫu
    expect((await loadTickets({ tatca: "1" })).rows).toHaveLength(1);
    expect((await loadTickets({ tatca: "1", tu: "2026-12-10", den: "2026-12-10" })).rows).toHaveLength(1);
    expect((await loadTickets({ tatca: "1", tu: "2026-12-11" })).rows).toHaveLength(0);
    expect((await loadTickets({ tatca: "1", q: "99991" })).rows).toHaveLength(1);

    const res = await exportCsv(new Request("http://localhost/quan-tri/ve-xuat/xuat-csv?tatca=1"));
    expect(res.status).toBe(200);
    const text = new TextDecoder().decode(new Uint8Array(await res.arrayBuffer()));
    const lines = text.trim().split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("7382199999991");
    expect(lines[1]).toContain(a.code);
    expect(await db().auditLog.count({ where: { action: "ticket.export" } })).toBe(1);
  });
});
