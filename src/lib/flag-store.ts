import { db } from "@/lib/db";
import { isEnabled, type FlagKey } from "@/lib/flags";

/** Đọc công tắc từ cơ sở dữ liệu. */
export function flagOn(key: FlagKey): Promise<boolean> {
  return isEnabled(key, (k) => db().featureFlag.findUnique({ where: { key: k }, select: { enabled: true } }));
}
