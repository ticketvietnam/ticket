import { describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { createAccount, setRole } from "@/lib/admin/accounts";
import { heldOrder } from "./helpers";

type Who = { id: string; email: string; role: "owner" | "admin" | "accountant" | "support" };
let who: Who | null = null;
vi.mock("@/lib/auth", () => ({
  currentAdmin: async () => who,
  requireAdmin: async () => who,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
const orderCsv = (await import("@/app/quan-tri/don-hang/xuat-csv/route")).GET;
const ticketCsv = (await import("@/app/quan-tri/ve-xuat/xuat-csv/route")).GET;
const { adminReject } = await import("@/app/quan-tri/yeu-cau/actions");

describe("phân quyền kế toán, CSKH", () => {
  it("chủ tạo và đổi được tài khoản kế toán, CSKH", async () => {
    const owner = await db().adminUser.create({ data: { email: "chu@tvn.test", role: "owner", passwordHash: "x" } });
    const actor = { id: owner.id, email: owner.email, role: "owner" as const };
    await createAccount(actor, "kt@tvn.test", "accountant");
    const kt = await db().adminUser.findUniqueOrThrow({ where: { email: "kt@tvn.test" } });
    expect(kt.role).toBe("accountant");
    await setRole(actor, kt.id, "support");
    expect((await db().adminUser.findUniqueOrThrow({ where: { id: kt.id } })).role).toBe("support");
  });

  it("CSV: kế toán xuất được, CSKH bị chặn", async () => {
    who = { id: "1", email: "kt@tvn.test", role: "accountant" };
    expect((await orderCsv(new Request("http://localhost/quan-tri/don-hang/xuat-csv"))).status).toBe(200);
    expect((await ticketCsv(new Request("http://localhost/quan-tri/ve-xuat/xuat-csv"))).status).toBe(200);
    who = { id: "2", email: "cskh@tvn.test", role: "support" };
    expect((await orderCsv(new Request("http://localhost/quan-tri/don-hang/xuat-csv"))).status).toBe(403);
    expect((await ticketCsv(new Request("http://localhost/quan-tri/ve-xuat/xuat-csv"))).status).toBe(403);
  });

  it("yêu cầu đổi/hoàn: CSKH xử lý được, kế toán chỉ xem", async () => {
    const o = await heldOrder("a@vidu.vn");
    const req = await db().serviceRequest.create({ data: { orderId: o.id, kind: "CHANGE", customerNote: "Đổi ngày" } });
    const form = new FormData();
    form.set("id", req.id);
    form.set("note", "Hết chỗ");
    who = { id: "1", email: "kt@tvn.test", role: "accountant" };
    expect((await adminReject({}, form)).error).toMatch(/chỉ được xem/);
    who = { id: "2", email: "cskh@tvn.test", role: "support" };
    expect((await adminReject({}, form)).ok).toBeTruthy();
    expect((await db().serviceRequest.findUniqueOrThrow({ where: { id: req.id } })).status).toBe("REJECTED");
  });
});
