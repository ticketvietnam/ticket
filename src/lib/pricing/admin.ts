import type { Admin } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/ops/audit";
import type { RuleInput } from "./fees";

export class FeeRuleError extends Error {}

/** Phí dịch vụ quyết định tiền khách trả: chỉ tài khoản chủ được sửa. */
function requireOwner(actor: Admin) {
  if (actor.role !== "owner") throw new FeeRuleError("Chỉ tài khoản chủ được sửa chính sách phí.");
}


const detailOf = (v: RuleInput) => ({
  ...v,
  validFrom: v.validFrom?.toISOString() ?? null,
  validTo: v.validTo?.toISOString() ?? null,
});

export async function createRule(actor: Admin, v: RuleInput, ip?: string) {
  requireOwner(actor);
  const r = await db().serviceFeeRule.create({ data: { ...v, createdBy: actor.email } });
  await audit({ actor: actor.email, action: "fee.create", target: r.id, detail: detailOf(v), ip });
  return r;
}

export async function updateRule(actor: Admin, id: string, v: RuleInput, ip?: string) {
  requireOwner(actor);
  const before = await db().serviceFeeRule.findUnique({ where: { id } });
  if (!before) throw new FeeRuleError("Không tìm thấy chính sách.");
  await db().serviceFeeRule.update({ where: { id }, data: { ...v, updatedBy: actor.email } });
  await audit({
    actor: actor.email,
    action: "fee.update",
    target: id,
    detail: { before: { name: before.name, airline: before.airline, scope: before.scope, adt: before.adt, chd: before.chd, inf: before.inf }, after: detailOf(v) },
    ip,
  });
}

export async function setRuleActive(actor: Admin, id: string, active: boolean, ip?: string) {
  requireOwner(actor);
  const r = await db().serviceFeeRule.updateMany({ where: { id }, data: { active, updatedBy: actor.email } });
  if (!r.count) throw new FeeRuleError("Không tìm thấy chính sách.");
  await audit({ actor: actor.email, action: "fee.toggle", target: id, detail: { active }, ip });
}

/** Xóa hẳn. Đơn đã đặt giữ bản chụp chính sách trong FlightOrder.feeRule nên không mất dấu. */
export async function deleteRule(actor: Admin, id: string, ip?: string) {
  requireOwner(actor);
  const r = await db().serviceFeeRule.findUnique({ where: { id } });
  if (!r) throw new FeeRuleError("Không tìm thấy chính sách.");
  await db().serviceFeeRule.delete({ where: { id } });
  await audit({ actor: actor.email, action: "fee.delete", target: id, detail: { name: r.name, adt: r.adt, chd: r.chd, inf: r.inf }, ip });
}
