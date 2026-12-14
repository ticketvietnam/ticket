export type Silo = {
  slug: "ve-may-bay" | "du-thuyen" | "tham-quan";
  name: string;
  tagline: string;
};

/** Ba phân hệ độc lập. Mỗi trang chỉ liên kết sang phân hệ khác ở dải cuối trang. */
export const SILOS: readonly Silo[] = [
  { slug: "ve-may-bay", name: "Vé máy bay", tagline: "Nội địa và quốc tế, giá minh bạch" },
  { slug: "du-thuyen", name: "Du thuyền", tagline: "Hạ Long, Lan Hạ, Nha Trang" },
  { slug: "tham-quan", name: "Vé tham quan", tagline: "Điểm vui chơi, bảo tàng, show diễn" },
] as const;

export function otherSilos(current: Silo["slug"]): Silo[] {
  return SILOS.filter((s) => s.slug !== current);
}
