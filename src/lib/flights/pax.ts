/** Số hành khách trong một lượt tìm, theo giới hạn của Tripota. */
export type Pax = { adt: number; chd: number; inf: number };

export const PAX_MAX_SEATS = 9;
export const PAX_MAX_INF = 4;

/** Giới hạn tăng/giảm của từng loại khách với số khách hiện tại. */
export function paxBounds(p: Pax): Record<keyof Pax, { min: number; max: number }> {
  const seats = PAX_MAX_SEATS - p.adt - p.chd;
  return {
    adt: { min: Math.max(1, p.inf), max: p.adt + seats },
    chd: { min: 0, max: Math.min(8, p.chd + seats) },
    inf: { min: 0, max: Math.min(PAX_MAX_INF, p.adt) },
  };
}

export function stepPax(p: Pax, key: keyof Pax, delta: 1 | -1): Pax {
  const b = paxBounds(p)[key];
  const v = Math.min(b.max, Math.max(b.min, p[key] + delta));
  return { ...p, [key]: v };
}

/** "1 người lớn, 2 trẻ em, 1 em bé". */
export function paxLabel(p: Pax): string {
  const out = [`${p.adt} người lớn`];
  if (p.chd) out.push(`${p.chd} trẻ em`);
  if (p.inf) out.push(`${p.inf} em bé`);
  return out.join(", ");
}

/** "3 khách" — dạng ngắn cho thanh tóm tắt. */
export function paxShort(p: Pax): string {
  const n = p.adt + p.chd + p.inf;
  return n === 1 ? "1 người lớn" : `${n} khách`;
}
