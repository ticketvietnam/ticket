/**
 * Danh mục sân bay cho ô chọn điểm đi/đến. Gồm 22 sân bay khai thác thương mại trong nước
 * và các điểm quốc tế phổ biến từ Việt Nam. Khách vẫn gõ được mã IATA bất kỳ (3 chữ cái).
 */
export type Airport = {
  code: string;
  city: string;
  name: string;
  country: string;
  /** Tên gọi khác để tìm: tên cũ, viết tắt, tên tiếng Anh. */
  aliases?: string[];
  /** Tọa độ (độ thập phân), có ở sân bay trong nước để tính khoảng cách cho trang chặng bay. */
  lat?: number;
  lon?: number;
};

export const AIRPORTS: Airport[] = [
  { code: "HAN", city: "Hà Nội", name: "Nội Bài", country: "VN", lat: 21.221, lon: 105.807, aliases: ["hanoi", "ha noi", "hn"] },
  { code: "SGN", city: "TP. Hồ Chí Minh", name: "Tân Sơn Nhất", country: "VN", lat: 10.819, lon: 106.652, aliases: ["sai gon", "saigon", "hcm", "tphcm", "ho chi minh"] },
  { code: "DAD", city: "Đà Nẵng", name: "Đà Nẵng", country: "VN", lat: 16.044, lon: 108.199, aliases: ["danang"] },
  { code: "CXR", city: "Nha Trang", name: "Cam Ranh", country: "VN", lat: 11.998, lon: 109.219, aliases: ["khanh hoa"] },
  { code: "PQC", city: "Phú Quốc", name: "Phú Quốc", country: "VN", lat: 10.17, lon: 103.993, aliases: ["kien giang"] },
  { code: "HPH", city: "Hải Phòng", name: "Cát Bi", country: "VN", lat: 20.819, lon: 106.725 },
  { code: "VII", city: "Vinh", name: "Vinh", country: "VN", lat: 18.738, lon: 105.671, aliases: ["nghe an"] },
  { code: "HUI", city: "Huế", name: "Phú Bài", country: "VN", lat: 16.401, lon: 107.703, aliases: ["hue", "thua thien hue"] },
  { code: "VCA", city: "Cần Thơ", name: "Cần Thơ", country: "VN", lat: 10.085, lon: 105.712 },
  { code: "DLI", city: "Đà Lạt", name: "Liên Khương", country: "VN", lat: 11.75, lon: 108.367, aliases: ["lam dong", "dalat"] },
  { code: "BMV", city: "Buôn Ma Thuột", name: "Buôn Ma Thuột", country: "VN", lat: 12.668, lon: 108.12, aliases: ["dak lak", "ban me thuot", "bmt"] },
  { code: "UIH", city: "Quy Nhơn", name: "Phù Cát", country: "VN", lat: 13.955, lon: 109.042, aliases: ["binh dinh"] },
  { code: "THD", city: "Thanh Hóa", name: "Thọ Xuân", country: "VN", lat: 19.902, lon: 105.468 },
  { code: "VDO", city: "Quảng Ninh", name: "Vân Đồn", country: "VN", lat: 21.118, lon: 107.415, aliases: ["ha long", "halong"] },
  { code: "VCS", city: "Côn Đảo", name: "Côn Đảo", country: "VN", lat: 8.732, lon: 106.633, aliases: ["con son", "ba ria vung tau"] },
  { code: "VCL", city: "Quảng Nam", name: "Chu Lai", country: "VN", lat: 15.403, lon: 108.706, aliases: ["tam ky", "hoi an"] },
  { code: "TBB", city: "Tuy Hòa", name: "Tuy Hòa", country: "VN", lat: 13.05, lon: 109.334, aliases: ["phu yen"] },
  { code: "PXU", city: "Pleiku", name: "Pleiku", country: "VN", lat: 14.004, lon: 108.017, aliases: ["gia lai"] },
  { code: "VKG", city: "Rạch Giá", name: "Rạch Giá", country: "VN", lat: 9.958, lon: 105.133 },
  { code: "CAH", city: "Cà Mau", name: "Cà Mau", country: "VN", lat: 9.178, lon: 105.178 },
  { code: "DIN", city: "Điện Biên", name: "Điện Biên Phủ", country: "VN", lat: 21.397, lon: 103.008 },
  { code: "VDH", city: "Đồng Hới", name: "Đồng Hới", country: "VN", lat: 17.515, lon: 106.591, aliases: ["quang binh"] },
  { code: "BKK", city: "Bangkok", name: "Suvarnabhumi", country: "TH", aliases: ["thai lan", "thailand"] },
  { code: "DMK", city: "Bangkok", name: "Don Mueang", country: "TH", aliases: ["thai lan"] },
  { code: "SIN", city: "Singapore", name: "Changi", country: "SG" },
  { code: "KUL", city: "Kuala Lumpur", name: "Kuala Lumpur", country: "MY", aliases: ["malaysia"] },
  { code: "PNH", city: "Phnôm Pênh", name: "Phnôm Pênh", country: "KH", aliases: ["phnom penh", "campuchia"] },
  { code: "VTE", city: "Viêng Chăn", name: "Wattay", country: "LA", aliases: ["vientiane", "lao"] },
  { code: "MNL", city: "Manila", name: "Ninoy Aquino", country: "PH", aliases: ["philippines"] },
  { code: "CGK", city: "Jakarta", name: "Soekarno-Hatta", country: "ID", aliases: ["indonesia"] },
  { code: "DPS", city: "Bali", name: "Ngurah Rai", country: "ID", aliases: ["denpasar"] },
  { code: "ICN", city: "Seoul", name: "Incheon", country: "KR", aliases: ["han quoc", "korea"] },
  { code: "PUS", city: "Busan", name: "Gimhae", country: "KR", aliases: ["han quoc"] },
  { code: "NRT", city: "Tokyo", name: "Narita", country: "JP", aliases: ["nhat ban", "japan"] },
  { code: "HND", city: "Tokyo", name: "Haneda", country: "JP", aliases: ["nhat ban"] },
  { code: "KIX", city: "Osaka", name: "Kansai", country: "JP", aliases: ["nhat ban"] },
  { code: "TPE", city: "Đài Bắc", name: "Đào Viên", country: "TW", aliases: ["taipei", "dai loan", "taiwan"] },
  { code: "KHH", city: "Cao Hùng", name: "Cao Hùng", country: "TW", aliases: ["kaohsiung", "dai loan"] },
  { code: "HKG", city: "Hồng Kông", name: "Hồng Kông", country: "HK", aliases: ["hong kong"] },
  { code: "CAN", city: "Quảng Châu", name: "Bạch Vân", country: "CN", aliases: ["guangzhou", "trung quoc"] },
  { code: "PVG", city: "Thượng Hải", name: "Phố Đông", country: "CN", aliases: ["shanghai", "trung quoc"] },
  { code: "PEK", city: "Bắc Kinh", name: "Thủ đô Bắc Kinh", country: "CN", aliases: ["beijing", "trung quoc"] },
  { code: "DXB", city: "Dubai", name: "Dubai", country: "AE" },
  { code: "DOH", city: "Doha", name: "Hamad", country: "QA" },
  { code: "SYD", city: "Sydney", name: "Kingsford Smith", country: "AU", aliases: ["uc", "australia"] },
  { code: "MEL", city: "Melbourne", name: "Tullamarine", country: "AU", aliases: ["uc", "australia"] },
  { code: "CDG", city: "Paris", name: "Charles de Gaulle", country: "FR", aliases: ["phap", "france"] },
  { code: "FRA", city: "Frankfurt", name: "Frankfurt", country: "DE", aliases: ["duc", "germany"] },
  { code: "LHR", city: "London", name: "Heathrow", country: "GB", aliases: ["luan don", "anh"] },
  { code: "LAX", city: "Los Angeles", name: "Los Angeles", country: "US", aliases: ["my", "usa"] },
  { code: "SFO", city: "San Francisco", name: "San Francisco", country: "US", aliases: ["my", "usa"] },
];

const BY_CODE = new Map(AIRPORTS.map((a) => [a.code, a]));

export function findAirport(code: string | null | undefined): Airport | undefined {
  return code ? BY_CODE.get(code.toUpperCase()) : undefined;
}

/** Bỏ dấu tiếng Việt, đổi đ→d, chữ thường, gom khoảng trắng. */
export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function airportLabel(code: string): string {
  const a = findAirport(code);
  return a ? `${a.city} (${a.code})` : code.toUpperCase();
}

export const isIataCode = (s: string) => /^[A-Za-z]{3}$/.test(s.trim());

/**
 * Gợi ý sân bay: khớp mã trước, rồi đầu tên thành phố/sân bay/tên khác, rồi chứa chuỗi.
 * Không gõ gì thì trả các điểm phổ biến (trong nước trước).
 */
export function searchAirports(query: string, limit = 8): Airport[] {
  const q = fold(query);
  if (!q) return AIRPORTS.slice(0, limit);
  const scored: { a: Airport; s: number; i: number }[] = [];
  AIRPORTS.forEach((a, i) => {
    const code = a.code.toLowerCase();
    const words = [a.city, a.name, ...(a.aliases ?? [])].map(fold);
    let s = 0;
    if (code === q) s = 100;
    else if (words.some((w) => w === q)) s = 90;
    else if (words.some((w) => w.startsWith(q))) s = 70;
    else if (code.startsWith(q)) s = 60;
    else if (words.some((w) => w.split(" ").some((part) => part.startsWith(q)))) s = 50;
    else if (words.some((w) => w.includes(q))) s = 30;
    if (s) scored.push({ a, s: s + (a.country === "VN" ? 5 : 0), i });
  });
  return scored.sort((x, y) => y.s - x.s || x.i - y.i).slice(0, limit).map((x) => x.a);
}

const VN_CODES = new Set(AIRPORTS.filter((a) => a.country === "VN").map((a) => a.code));

/** Sân bay trong nước (theo danh mục; mã lạ coi là quốc tế). */
export function isVnAirport(code: string | null | undefined): boolean {
  return !!code && VN_CODES.has(code.toUpperCase());
}
