import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { invoiceLines } from "@/lib/invoice/build";
import { createRule, deleteRule, FeeRuleError, setRuleActive } from "@/lib/pricing/admin";
import { heldOrder } from "./helpers";

const owner = { id: "o", email: "chu@vidu.vn", role: "owner" as const };
const staff = { id: "a", email: "nv@vidu.vn", role: "admin" as const };
const input = { name: "Mặc định", airline: null, scope: "ALL" as const, adt: 80_000, chd: 60_000, inf: 0, validFrom: null, validTo: null, priority: 0 };

describe("quản lý chính sách phí", () => {
  it("chỉ chủ được sửa, mọi thay đổi ghi nhật ký", async () => {
    await expect(createRule(staff, input)).rejects.toBeInstanceOf(FeeRuleError);
    const r = await createRule(owner, input);
    await setRuleActive(owner, r.id, false);
    await deleteRule(owner, r.id);
    const actions = (await db().auditLog.findMany({ orderBy: { createdAt: "asc" } })).map((a) => a.action);
    expect(actions).toEqual(["fee.create", "fee.toggle", "fee.delete"]);
  });

  it("lượt tìm sau khi thêm chính sách áp phí ngay; hóa đơn ghi đúng phí của đơn", async () => {
    await createRule(owner, input);
    const o = await heldOrder();
    expect(o.serviceFee).toBe(80_000);
    expect(o.totalAmount - o.netAmount!).toBe(80_000);
    const [line] = invoiceLines(o, { mode: "service_fee", serviceFee: 0, vatRate: "8" });
    expect(line.total).toBe(80_000);
  });

  it("đơn không có chính sách: bán đúng giá nhập", async () => {
    const o = await heldOrder();
    expect(o.serviceFee).toBe(0);
    expect(o.totalAmount).toBe(o.netAmount);
  });
});
