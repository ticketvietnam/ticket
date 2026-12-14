import { z } from "zod";
import type { TripotaContact, TripotaPassenger } from "@/lib/tripota/types";

/** Bỏ dấu tiếng Việt, viết hoa: "Nguyễn Văn Đức" → "NGUYEN VAN DUC" (tên trên vé). */
export function toTicketName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

const name = z
  .string()
  .transform(toTicketName)
  .pipe(z.string().regex(/^[A-Z]+( [A-Z]+)*$/, "Tên chỉ gồm chữ cái").max(40));

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày dạng YYYY-MM-DD");

export const passengerInput = z.object({
  type: z.enum(["ADT", "CHD", "INF"]),
  gender: z.enum(["M", "F"]),
  surname: name,
  givenName: name,
  dateOfBirth: isoDate.optional(),
  passport: z
    .object({
      number: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{6,15}$/, "Số hộ chiếu không hợp lệ"),
      national: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Quốc tịch 3 chữ, ví dụ VNM"),
      expiryDate: isoDate,
    })
    .optional(),
});
export type PassengerInput = z.infer<typeof passengerInput>;

export const contactInput = z.object({
  name: z.string().trim().min(2, "Nhập họ tên người liên hệ").max(80),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s.-]/g, ""))
    .pipe(z.string().regex(/^(\+?84|0)\d{9,10}$/, "Số điện thoại không hợp lệ")),
  email: z.email("Email không hợp lệ").max(120),
});
export type ContactInput = z.infer<typeof contactInput>;

export const holdInput = z.object({
  offerId: z.string().min(8).max(40),
  contact: contactInput,
  passengers: z.array(passengerInput).min(1).max(13),
  /** Tổng tiền khách đã thấy và đồng ý; khác giá hãng vừa kiểm thì phải đồng ý lại. */
  acceptedTotal: z.number().int().positive(),
  /** Khách tích "đã đọc điều kiện vé và điều khoản". */
  acceptTerms: z.literal(true, { error: "Vui lòng đồng ý điều kiện vé và điều khoản" }),
});
export type HoldInput = z.infer<typeof holdInput>;

/** Tuổi tròn năm tại ngày bay. */
export function ageOn(dateOfBirth: string, onDate: string): number {
  const [by, bm, bd] = dateOfBirth.split("-").map(Number);
  const [y, m, d] = onDate.split("-").map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

/**
 * Kiểm tra danh sách hành khách khớp với số khách lúc tìm và đúng độ tuổi tại ngày bay.
 * Trả danh sách lỗi (rỗng = hợp lệ).
 */
export function checkPassengers(
  list: PassengerInput[],
  expected: { adt: number; chd: number; inf: number },
  departDate: string,
  needPassport: boolean,
  /** Ngày bay cuối (chiều về); hộ chiếu phải còn hạn tới ngày này. */
  lastDate: string = departDate,
): string[] {
  const errors: string[] = [];
  const count = (t: string) => list.filter((p) => p.type === t).length;
  if (count("ADT") !== expected.adt || count("CHD") !== expected.chd || count("INF") !== expected.inf) {
    errors.push("Số hành khách không khớp với lúc tìm chuyến.");
  }
  list.forEach((p, i) => {
    const label = `Hành khách ${i + 1}`;
    if (p.type !== "ADT" && !p.dateOfBirth) errors.push(`${label}: cần ngày sinh.`);
    if (p.dateOfBirth) {
      if (p.dateOfBirth > departDate) errors.push(`${label}: ngày sinh sau ngày bay.`);
      const age = ageOn(p.dateOfBirth, departDate);
      if (p.type === "ADT" && age < 12) errors.push(`${label}: người lớn phải từ 12 tuổi.`);
      if (p.type === "CHD" && (age < 2 || age >= 12)) errors.push(`${label}: trẻ em từ 2 đến dưới 12 tuổi.`);
      if (p.type === "INF" && age >= 2) errors.push(`${label}: em bé dưới 2 tuổi.`);
    }
    if (needPassport && !p.passport) errors.push(`${label}: chuyến quốc tế cần hộ chiếu.`);
    if (p.passport && p.passport.expiryDate <= lastDate) errors.push(`${label}: hộ chiếu hết hạn trước ngày bay.`);
  });
  return errors;
}

function title(p: PassengerInput): string {
  if (p.type === "ADT") return p.gender === "M" ? "MR" : "MS";
  return p.gender === "M" ? "MSTR" : "MISS";
}

/** Chuyển sang định dạng hành khách của Tripota. Em bé gắn lần lượt với từng người lớn. */
export function toTripotaPassengers(list: PassengerInput[]): TripotaPassenger[] {
  const ordered = [...list.filter((p) => p.type === "ADT"), ...list.filter((p) => p.type === "CHD"), ...list.filter((p) => p.type === "INF")];
  let infant = 0;
  return ordered.map((p, i) => {
    const gender = p.gender === "M";
    const out: TripotaPassenger = {
      index: i + 1,
      type: p.type,
      title: title(p),
      surname: p.surname,
      givenName: p.givenName,
      gender,
      ...(p.dateOfBirth ? { dateOfBirth: p.dateOfBirth } : {}),
    };
    if (p.type === "INF") out.parentId = ++infant; // người lớn thứ 1, 2, ... (index bắt đầu từ 1)
    if (p.passport) {
      out.document = {
        type: "P",
        number: p.passport.number,
        national: p.passport.national,
        issueCountry: p.passport.national,
        expiryDate: p.passport.expiryDate,
        surName: p.surname,
        givenName: p.givenName,
        dateOfBirth: p.dateOfBirth,
        gender,
      };
    }
    return out;
  });
}

/** Liên hệ gửi Tripota: đại lý (từ .env) là contact, khách là guestContact. */
export function toTripotaContacts(c: ContactInput): { contact: TripotaContact; guestContact: TripotaContact } {
  const guest: TripotaContact = {
    name: toTicketName(c.name),
    phone: c.phone,
    email: c.email,
    country: "VN",
    receiveEmail: false,
    language: "vi",
  };
  const e = process.env;
  const agency: TripotaContact =
    e.TRIPOTA_AGENCY_NAME && e.TRIPOTA_AGENCY_EMAIL && e.TRIPOTA_AGENCY_PHONE
      ? { name: e.TRIPOTA_AGENCY_NAME, email: e.TRIPOTA_AGENCY_EMAIL, phone: e.TRIPOTA_AGENCY_PHONE, country: "VN", receiveEmail: false, language: "vi" }
      : guest;
  return { contact: agency, guestContact: guest };
}
