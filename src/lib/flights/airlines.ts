/** Tên hãng hiển thị trên thẻ chuyến. Mã lạ thì hiện chính mã. */
const AIRLINES: Record<string, string> = {
  VN: "Vietnam Airlines",
  VJ: "Vietjet Air",
  QH: "Bamboo Airways",
  VU: "Vietravel Airlines",
  BL: "Pacific Airlines",
  "9G": "Sun PhuQuoc Airways",
  "0V": "VASCO",
  TG: "Thai Airways",
  SQ: "Singapore Airlines",
  CX: "Cathay Pacific",
  KE: "Korean Air",
  OZ: "Asiana Airlines",
  JL: "Japan Airlines",
  NH: "ANA",
  CZ: "China Southern",
  MU: "China Eastern",
  AK: "AirAsia",
  FD: "Thai AirAsia",
  TR: "Scoot",
  EK: "Emirates",
  QR: "Qatar Airways",
};

export function airlineName(code: string): string {
  return AIRLINES[code.toUpperCase()] ?? code.toUpperCase();
}

/**
 * Trang làm thủ tục trực tuyến của các hãng nội địa (kiểm tra 15/12/2026). Hãng khác: không có link,
 * email nhắc khách xem trên website của hãng. Hãng đổi đường dẫn thì sửa ở đây.
 */
const CHECKIN: Record<string, string> = {
  VN: "https://www.vietnamairlines.com/vn/vi/travel-information/check-in/online-check-in",
  BL: "https://www.vietnamairlines.com/vn/vi/travel-information/check-in/online-check-in",
  VJ: "https://www.vietjetair.com/en/checkin",
  QH: "https://www.bambooairways.com/vn-en/web-check-in/",
  VU: "https://www.vietravelairlines.com/",
};

export function checkinUrl(code: string | null | undefined): string | null {
  return code ? (CHECKIN[code.toUpperCase()] ?? null) : null;
}
