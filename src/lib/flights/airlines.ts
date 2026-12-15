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
