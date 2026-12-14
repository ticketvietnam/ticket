import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import type { Admin } from "@/lib/auth";
import { AccountError, changeOwnPassword, createAccount, resetPassword, setDisabled, setRole } from "@/lib/admin/accounts";
import { hashPassword, verifyPassword } from "@/lib/password";
import { audit, listAudit } from "@/lib/ops/audit";

async function makeOwner(email = "chu@tvn.test"): Promise<Admin> {
  const u = await db().adminUser.create({ data: { email, role: "owner", passwordHash: await hashPassword("mat-khau-cu-123") } });
  return { id: u.id, email: u.email, role: "owner" };
}

describe("tài khoản quản trị", () => {
  it("chủ tạo tài khoản: mật khẩu tạm, buộc đổi, ghi nhật ký", async () => {
    const owner = await makeOwner();
    const r = await createAccount(owner, " NV@TVN.test ", "admin", "1.2.3.4");
    expect(r.email).toBe("nv@tvn.test");
    expect(r.password.length).toBeGreaterThanOrEqual(12);
    const u = await db().adminUser.findUniqueOrThrow({ where: { email: "nv@tvn.test" } });
    expect(u.mustChangePassword).toBe(true);
    expect(await verifyPassword(r.password, u.passwordHash)).toBe(true);
    const log = await listAudit({ action: "admin.create" });
    expect(log[0]).toMatchObject({ actor: "chu@tvn.test", target: "nv@tvn.test", ip: "1.2.3.4" });
    await expect(createAccount(owner, "nv@tvn.test", "admin")).rejects.toThrow(AccountError);
  });

  it("quản trị thường không quản lý được tài khoản", async () => {
    await makeOwner();
    const u = await db().adminUser.create({ data: { email: "a@tvn.test", role: "admin", passwordHash: "x" } });
    const a: Admin = { id: u.id, email: u.email, role: "admin" };
    await expect(createAccount(a, "b@tvn.test", "admin")).rejects.toThrow("Chỉ tài khoản chủ");
  });

  it("không tự khóa hay đổi quyền chính mình; có hai chủ thì hạ được một", async () => {
    const owner = await makeOwner();
    await expect(setDisabled(owner, owner.id, true)).rejects.toThrow("chính mình");
    await expect(setRole(owner, owner.id, "admin")).rejects.toThrow("chính mình");
    const other = await db().adminUser.create({ data: { email: "chu2@tvn.test", role: "owner", passwordHash: "x" } });
    // Hai chủ: hạ một người được.
    await setRole(owner, other.id, "admin");
    expect((await db().adminUser.findUniqueOrThrow({ where: { id: other.id } })).role).toBe("admin");
  });

  it("khóa tài khoản xóa mọi phiên", async () => {
    const owner = await makeOwner();
    const u = await db().adminUser.create({ data: { email: "nv@tvn.test", role: "admin", passwordHash: "x" } });
    await db().adminSession.create({ data: { id: "s1", userId: u.id, expiresAt: new Date(Date.now() + 86_400_000) } });
    await setDisabled(owner, u.id, true);
    expect(await db().adminSession.count({ where: { userId: u.id } })).toBe(0);
    expect((await db().adminUser.findUniqueOrThrow({ where: { id: u.id } })).disabledAt).not.toBeNull();
  });

  it("hạ chủ cuối cùng bị chặn", async () => {
    const a = await makeOwner();
    const b = await db().adminUser.create({ data: { email: "b@tvn.test", role: "owner", passwordHash: "x", disabledAt: new Date() } });
    const bAdmin: Admin = { id: b.id, email: b.email, role: "owner" };
    await expect(setRole(bAdmin, a.id, "admin")).rejects.toThrow("ít nhất một tài khoản chủ");
    await expect(setDisabled(bAdmin, a.id, true)).rejects.toThrow("ít nhất một tài khoản chủ");
  });

  it("cấp mật khẩu tạm và tự đổi mật khẩu", async () => {
    const owner = await makeOwner();
    const u = await db().adminUser.create({ data: { email: "nv@tvn.test", role: "admin", passwordHash: "x" } });
    const { password } = await resetPassword(owner, u.id);
    const me: Admin = { id: u.id, email: u.email, role: "admin", mustChangePassword: true };
    await db().adminSession.createMany({
      data: [
        { id: "cur", userId: u.id, expiresAt: new Date(Date.now() + 86_400_000) },
        { id: "old", userId: u.id, expiresAt: new Date(Date.now() + 86_400_000) },
      ],
    });
    await expect(changeOwnPassword(me, "sai", "mot-mat-khau-moi-dai", "cur")).rejects.toThrow("không đúng");
    await expect(changeOwnPassword(me, password, "ngan", "cur")).rejects.toThrow("ít nhất");
    await expect(changeOwnPassword(me, password, "nv-nv-nv-nv-nv-12345", "cur")).rejects.toThrow("tên email");
    await changeOwnPassword(me, password, "Mot-Mat-Khau-Moi-2026", "cur");
    const after = await db().adminUser.findUniqueOrThrow({ where: { id: u.id } });
    expect(after.mustChangePassword).toBe(false);
    expect(await verifyPassword("Mot-Mat-Khau-Moi-2026", after.passwordHash)).toBe(true);
    expect((await db().adminSession.findMany({ where: { userId: u.id } })).map((s) => s.id)).toEqual(["cur"]);
  });

  it("nhật ký lọc theo thao tác, người làm, phân trang", async () => {
    await audit({ actor: "a@x.vn", action: "flag.set", target: "tripota.issue", detail: { enabled: true } });
    await audit({ actor: "b@x.vn", action: "refund.record", target: "o1", detail: { amount: 100 } });
    expect(await listAudit({ action: "flag.set" })).toHaveLength(1);
    expect(await listAudit({ actor: "B@X" })).toHaveLength(1);
    expect(await listAudit({ before: new Date(Date.now() - 60_000) })).toHaveLength(0);
  });
});
