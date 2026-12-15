import { db } from "@/lib/db";
import type { FeeRule } from "./fees";

let override: FeeRule[] | null = null;

/**
 * Chính sách đang bật. Đọc DB mỗi lượt tìm (bảng rất nhỏ): trang quản trị và API tìm chuyến có thể chạy ở
 * hai bản module khác nhau trong Next, nên không nhớ tạm ở đây để chính sách mới áp ngay.
 */
export async function loadFeeRules(): Promise<FeeRule[]> {
  if (override) return override;
  if (!process.env.DATABASE_URL) return [];
  return db().serviceFeeRule.findMany({ where: { active: true }, orderBy: { id: "asc" } });
}

/** Dấu vân tay của bộ chính sách, ghép vào khóa nhớ kết quả tìm: đổi chính sách là tìm lại. */
export function rulesKey(rules: FeeRule[]): string {
  return rules
    .map((r) => [r.id, r.airline, r.scope, r.adt, r.chd, r.inf, r.validFrom?.getTime(), r.validTo?.getTime(), r.priority].join(":"))
    .join("|");
}

/** Chỉ dùng trong test. null = đọc DB như thường. */
export function setFeeRulesForTests(rules: FeeRule[] | null) {
  override = rules;
}
