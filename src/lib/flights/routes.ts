import { findAirport, fold, type Airport } from "./airports";

/**
 * Chặng bay nội địa có trang riêng (/ve-may-bay/[chang]) cho tìm kiếm Google.
 * Mỗi cặp sinh hai chiều. Chỉ là danh mục trang nội dung: có chuyến hay không vẫn do kết quả tìm.
 */
const PAIRS: [string, string][] = [
  ["HAN", "SGN"],
  ["HAN", "DAD"],
  ["SGN", "DAD"],
  ["HAN", "PQC"],
  ["SGN", "PQC"],
  ["HAN", "CXR"],
  ["SGN", "CXR"],
  ["HAN", "DLI"],
  ["SGN", "DLI"],
  ["SGN", "HPH"],
  ["SGN", "VII"],
  ["SGN", "HUI"],
  ["HAN", "HUI"],
  ["SGN", "THD"],
  ["SGN", "VDO"],
  ["SGN", "UIH"],
  ["HAN", "UIH"],
  ["HAN", "VCA"],
  ["HAN", "BMV"],
  ["SGN", "VCS"],
];

export type FlightRoute = { slug: string; from: Airport; to: Airport };

export function citySlug(a: Airport): string {
  return fold(a.city).replace(/ /g, "-");
}

export function routeSlug(from: Airport, to: Airport): string {
  return `${citySlug(from)}-di-${citySlug(to)}`;
}

export const ROUTES: FlightRoute[] = PAIRS.flatMap(([a, b]) => [
  [a, b],
  [b, a],
]).map(([f, t]) => {
  const from = findAirport(f)!;
  const to = findAirport(t)!;
  return { slug: routeSlug(from, to), from, to };
});

const BY_SLUG = new Map(ROUTES.map((r) => [r.slug, r]));

export function findRoute(slug: string): FlightRoute | undefined {
  return BY_SLUG.get(slug);
}

export function routeFor(from: string, to: string): FlightRoute | undefined {
  return ROUTES.find((r) => r.from.code === from && r.to.code === to);
}

export const routePath = (r: FlightRoute) => `/ve-may-bay/${r.slug}`;

/** Khoảng cách đường tròn lớn giữa hai sân bay (km), làm tròn tới 10 km. */
export function distanceKm(a: Airport, b: Airport): number | undefined {
  if (a.lat == null || a.lon == null || b.lat == null || b.lon == null) return undefined;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.sqrt(h));
  return Math.round(km / 10) * 10;
}

/**
 * Thời gian bay thẳng ước tính (phút): bay bằng ~750 km/h cộng 25 phút cất hạ cánh,
 * làm tròn tới 5 phút. Chỉ để tham khảo; giờ thật hiện ở từng chuyến khi tìm.
 */
export function estimatedMinutes(km: number): number {
  return Math.round(((km / 750) * 60 + 25) / 5) * 5;
}

export function minutesLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} phút`;
  return m ? `${h} giờ ${m} phút` : `${h} giờ`;
}

/** Các chặng khác cùng điểm đi hoặc cùng điểm đến, để liên kết nội bộ. */
export function relatedRoutes(r: FlightRoute) {
  return {
    sameFrom: ROUTES.filter((x) => x.from.code === r.from.code && x.slug !== r.slug),
    sameTo: ROUTES.filter((x) => x.to.code === r.to.code && x.slug !== r.slug),
    reverse: routeFor(r.to.code, r.from.code),
  };
}

export type RouteFaq = { q: string; a: string };

export function routeFaq(r: FlightRoute): RouteFaq[] {
  const km = distanceKm(r.from, r.to);
  const A = r.from.city;
  const B = r.to.city;
  const out: RouteFaq[] = [];
  if (km) {
    out.push({
      q: `Bay từ ${A} đến ${B} mất bao lâu?`,
      a: `Chuyến bay thẳng ${A} đi ${B} mất khoảng ${minutesLabel(estimatedMinutes(km))}, ước tính theo khoảng cách đường bay khoảng ${km.toLocaleString("vi-VN")} km. Giờ cất cánh, hạ cánh chính xác hiện ở từng chuyến khi bạn tìm.`,
    });
  }
  out.push(
    {
      q: `Chuyến bay đến ${B} hạ cánh ở sân bay nào?`,
      a: `${B} có sân bay ${r.to.name}, mã ${r.to.code}. Chuyến bay từ ${A} cất cánh tại sân bay ${r.from.name} (${r.from.code}).`,
    },
    {
      q: `Vé máy bay ${A} đi ${B} được mang bao nhiêu hành lý?`,
      a: "Hành lý xách tay và ký gửi tùy hãng bay và hạng vé. Khi chọn chuyến, bạn xem mức hành lý và điều kiện đổi, hoàn của vé trước khi giữ chỗ.",
    },
    {
      q: `Làm sao tìm vé ${A} đi ${B} giá tốt?`,
      a: "Đặt sớm và linh hoạt ngày bay. Trang kết quả có dải ngày để so giá các ngày lân cận, sắp xếp theo giá thấp nhất và lọc theo hãng, giờ bay.",
    },
    {
      q: "Tôi thanh toán bằng cách nào?",
      a: "Sau khi giữ chỗ, bạn thanh toán qua cổng VNPay hoặc chuyển khoản bằng mã VietQR. Hệ thống tự xác nhận khi nhận được tiền và gửi vé điện tử qua email.",
    },
  );
  return out;
}

export function routeJsonLd(r: FlightRoute, base: string) {
  const url = `${base}${routePath(r)}`;
  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Trang chủ", item: `${base}/` },
        { "@type": "ListItem", position: 2, name: "Vé máy bay", item: `${base}/ve-may-bay` },
        { "@type": "ListItem", position: 3, name: `${r.from.city} đi ${r.to.city}`, item: url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: routeFaq(r).map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ];
}

/** Trang tĩnh cùng cấp với trang chặng trong /ve-may-bay. */
const FLIGHT_PAGES = new Set(["dat-cho", "thanh-toan-thu", "don"]);

/** /ve-may-bay/<x> mà x không phải chặng có trong danh mục, cũng không phải trang tĩnh. */
export function isUnknownRoutePath(path: string): boolean {
  const m = /^\/ve-may-bay\/([^/]+)\/?$/.exec(path);
  return !!m && !FLIGHT_PAGES.has(m[1]) && !BY_SLUG.has(decodeURIComponent(m[1]));
}
