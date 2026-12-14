import { z } from "zod";

/** Hệ đặt chỗ Tripota: một search chỉ hỏi một hệ. */
export const SYSTEMS = ["VJ", "1A", "TH", "AK"] as const;
export type TripotaSystem = (typeof SYSTEMS)[number];

const iata = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Mã sân bay gồm 3 chữ cái");

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày dạng YYYY-MM-DD");

/** Yêu cầu tìm chuyến từ trang web (một chiều hoặc khứ hồi). */
export const searchInput = z
  .object({
    from: iata,
    to: iata,
    departDate: isoDate,
    returnDate: isoDate.optional(),
    adt: z.number().int().min(1).max(9).default(1),
    chd: z.number().int().min(0).max(8).default(0),
    inf: z.number().int().min(0).max(4).default(0),
  })
  .refine((v) => v.from !== v.to, { message: "Điểm đi và điểm đến phải khác nhau", path: ["to"] })
  .refine((v) => v.inf <= v.adt, { message: "Mỗi em bé cần đi cùng một người lớn", path: ["inf"] })
  .refine((v) => !v.returnDate || v.returnDate >= v.departDate, {
    message: "Ngày về phải sau ngày đi",
    path: ["returnDate"],
  });
export type SearchInput = z.infer<typeof searchInput>;

// ---- Phản hồi Tripota (chỉ những trường đang dùng; phần còn lại giữ nguyên) ----

const segment = z.looseObject({
  seatAvl: z.number(),
  startPoint: z.string(),
  endPoint: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  flightNumber: z.string(),
  marketingCarrier: z.string(),
  operatingCarrier: z.string().nullish(),
  fareClass: z.string().nullish(),
  cabinCode: z.string().nullish(),
  handBaggage: z.string().nullish(),
  freeBaggage: z.string().nullish(),
  duration: z.number().nullish(),
});

const flight = z.looseObject({
  flightId: z.number(),
  leg: z.number(),
  startPoint: z.string(),
  endPoint: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  duration: z.number().nullish(),
  stopNum: z.number().nullish(),
  noRefund: z.boolean().nullish(),
  segments: z.array(segment),
  flightValue: z.string(),
});

const option = z.looseObject({ optionId: z.number(), flights: z.array(flight) });

const fareData = z.looseObject({
  fareDataId: z.number(),
  currency: z.string(),
  adt: z.number(),
  chd: z.number(),
  inf: z.number(),
  priceAdt: z.number(),
  priceChd: z.number(),
  priceInf: z.number(),
  totalPrice: z.number(),
  options: z.array(option),
});

export const searchResponse = z.array(
  z.looseObject({
    system: z.string().nullish(),
    status: z.boolean().nullish(),
    error: z.looseObject({ id: z.string().nullish(), message: z.string().nullish() }).nullish(),
    fareDatas: z.array(fareData).nullish(),
  }),
);
export type SearchResponse = z.infer<typeof searchResponse>;

export const signInResponse = z.looseObject({
  accessToken: z.string(),
  expiresIn: z.number().nullish(),
  expiresAt: z.string().nullish(),
});

/** Một lựa chọn chuyến bay đã chuẩn hoá để hiển thị. */
export type FlightOffer = {
  id: string;
  system: string;
  currency: string;
  priceAdt: number;
  totalPrice: number;
  /** Mỗi phần tử là một chiều (đi, về). */
  journeys: {
    leg: number;
    from: string;
    to: string;
    departAt: string;
    arriveAt: string;
    durationMin: number | null;
    stops: number;
    noRefund: boolean;
    carriers: string[];
    flightNumbers: string[];
    fareClass: string | null;
    handBaggage: string | null;
    freeBaggage: string | null;
    minSeatAvl: number;
  }[];
};

// ---- Giữ chỗ ----

const errorShape = z.looseObject({ id: z.string().nullish(), message: z.string().nullish() }).nullish();

export const selectResponse = z.looseObject({
  system: z.string().nullish(),
  status: z.boolean().nullish(),
  error: errorShape,
  totalPrice: z.number().nullish(),
  fareDatas: z.array(z.looseObject({ isDomestic: z.boolean().nullish(), totalPrice: z.number().nullish() })).nullish(),
});
export type SelectResponse = z.infer<typeof selectResponse>;

export const bookResponse = z.looseObject({
  system: z.string().nullish(),
  status: z.boolean().nullish(),
  error: errorShape,
  bookingCode: z.string().nullish(),
  totalAmount: z.number().nullish(),
  expirationDate: z.string().nullish(),
  timePurchase: z.string().nullish(),
});
export type BookResponse = z.infer<typeof bookResponse>;

const ticket = z.looseObject({
  passengerType: z.string().nullish(),
  surname: z.string().nullish(),
  givenName: z.string().nullish(),
  ticketNumber: z.string().nullish(),
  ticketType: z.string().nullish(),
  ticketStatus: z.string().nullish(),
});
export type Ticket = z.infer<typeof ticket>;

export const issueResponse = z.looseObject({
  system: z.string().nullish(),
  status: z.boolean().nullish(),
  error: errorShape,
  tickets: z.array(ticket).nullish(),
});

export const retrieveResponse = z.looseObject({
  tickets: z.array(ticket).nullish(),
  system: z.string().nullish(),
  status: z.boolean().nullish(),
  error: errorShape,
  bookingCode: z.string().nullish(),
  /** OK | TICKETED | CANCELED | PENDINGISSUE */
  bookingStatus: z.string().nullish(),
  totalAmount: z.number().nullish(),
  expirationDate: z.string().nullish(),
});
export type RetrieveResponse = z.infer<typeof retrieveResponse>;

export const cancelResponse = z.looseObject({
  system: z.string().nullish(),
  status: z.boolean().nullish(),
  error: errorShape,
});

export type TripotaContact = {
  name: string;
  phone: string;
  email: string;
  title?: string;
  country?: string;
  receiveEmail: boolean;
  language?: string;
};

export type TripotaPassenger = {
  index: number;
  type: "ADT" | "CHD" | "INF";
  title: string;
  surname: string;
  givenName: string;
  gender: boolean;
  dateOfBirth?: string;
  parentId?: number;
  phone?: string;
  email?: string;
  document?: {
    type: "P";
    number: string;
    national: string;
    issueCountry: string;
    expiryDate: string;
    surName: string;
    givenName: string;
    dateOfBirth?: string;
    gender: boolean;
  };
};

export type BookRequest = {
  system: string;
  flightValues: string[];
  contact: TripotaContact;
  guestContact?: TripotaContact;
  passengers: TripotaPassenger[];
};
