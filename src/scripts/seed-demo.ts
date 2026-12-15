/**
 * Tạo (hoặc xóa) bộ đơn mẫu đủ mọi trạng thái, để UX/UI xem trang đơn, email, quản trị và đối soát
 * khi chưa có Tripota, cổng thanh toán, Resend và Telegram thật.
 *
 *   pnpm seed:demo          # xóa bộ cũ rồi tạo lại
 *   pnpm seed:demo --xoa    # chỉ xóa
 *   (server) docker compose --profile migrate run --rm migrate \
 *              node_modules/.bin/tsx src/scripts/seed-demo.ts
 *
 * An toàn với dữ liệu thật:
 * - Mã đơn bắt đầu bằng TVNMAU, mode=mock, đơn nội bộ (không tính doanh thu).
 * - Email khách ở tên miền example.com và được đánh dấu "chỉ ghi log": không bao giờ gửi đi.
 * - Cảnh báo của các đơn này được ghi nhận ngay ("chỉ ghi log"), nên không gửi lên Telegram.
 * - Email chứa "giu-trangthai": worker không tự hủy, không tự xuất vé các đơn này.
 */
import { randomBytes } from "node:crypto";
import type { Prisma } from "../generated/prisma/client";
import { appUrl } from "../lib/app-url";
import { hashAccess, ORDER_STATUS } from "../lib/booking/orders";
import type { PassengerInput } from "../lib/booking/passengers";
import { db } from "../lib/db";
import { enqueueOrderEmail } from "../lib/email/outbox";
import type { EmailKind } from "../lib/email/templates";
import { queueAnomalyAlerts } from "../lib/ops/alerts";
import { mockSearch, mockTickets } from "../lib/tripota/mock";
import { normalizeSearch } from "../lib/tripota/normalize";
import { searchInput } from "../lib/tripota/types";

export const DEMO_PREFIX = "TVNMAU";
const CONTACT_EMAIL = "khach.mau+giu-trangthai@example.com";

const MIN = 60_000;
const HOUR = 60 * MIN;

function isoDay(daysAhead: number): string {
  return new Date(Date.now() + daysAhead * 24 * HOUR + 7 * HOUR).toISOString().slice(0, 10);
}

function offerFor(system: string, from: string, to: string, depart: number, ret: number | null, adt = 1, chd = 0, inf = 0, pick = 0) {
  const input = searchInput.parse({
    from,
    to,
    departDate: isoDay(depart),
    ...(ret !== null ? { returnDate: isoDay(ret) } : {}),
    adt,
    chd,
    inf,
  });
  const offers = normalizeSearch(mockSearch(system, input));
  return offers[Math.min(pick, offers.length - 1)];
}

const ADULT_1: PassengerInput = { type: "ADT", gender: "M", surname: "NGUYEN", givenName: "VAN AN" };
const ADULT_2: PassengerInput = { type: "ADT", gender: "F", surname: "TRAN", givenName: "THI BICH NGOC" };
const CHILD: PassengerInput = { type: "CHD", gender: "M", surname: "NGUYEN", givenName: "MINH KHOI", dateOfBirth: "2019-05-14" };
const INTL: PassengerInput = {
  type: "ADT",
  gender: "F",
  surname: "LE",
  givenName: "HOANG MAI",
  dateOfBirth: "1990-08-02",
  passport: { number: "C1234567", national: "VNM", expiryDate: "2031-03-20" },
};

type Spec = {
  label: string;
  status: string;
  offer: ReturnType<typeof offerFor>;
  passengers: PassengerInput[];
  contactName: string;
  holdMs?: number;
  paidAgoMs?: number;
  issued?: boolean;
  lastError?: string;
  emails: EmailKind[];
};

function specs(): Spec[] {
  return [
    { label: "Chờ thanh toán", status: ORDER_STATUS.held, offer: offerFor("VJ", "HAN", "SGN", 12, null), passengers: [ADULT_1], contactName: "Nguyễn Văn An", holdMs: 24 * HOUR, emails: ["hold"] },
    { label: "Sắp hết hạn giữ chỗ (không còn thanh toán)", status: ORDER_STATUS.held, offer: offerFor("1A", "SGN", "DAD", 5, null, 1, 0, 0, 1), passengers: [ADULT_2], contactName: "Trần Thị Bích Ngọc", holdMs: 18 * MIN, emails: ["hold"] },
    { label: "Giữ chỗ không thành công", status: ORDER_STATUS.holdFailed, offer: offerFor("VJ", "HAN", "PQC", 20, 24), passengers: [ADULT_1, ADULT_2], contactName: "Nguyễn Văn An", lastError: "Hãng báo hết chỗ cho lựa chọn này (dữ liệu mẫu)", emails: [] },
    { label: "Đã hủy", status: ORDER_STATUS.cancelled, offer: offerFor("1A", "HAN", "CXR", 9, null), passengers: [ADULT_1], contactName: "Nguyễn Văn An", holdMs: -2 * HOUR, emails: ["hold"] },
    { label: "Hết hạn giữ chỗ", status: ORDER_STATUS.expired, offer: offerFor("VJ", "SGN", "HAN", 7, null), passengers: [ADULT_2], contactName: "Trần Thị Bích Ngọc", holdMs: -1 * HOUR, emails: ["hold"] },
    { label: "Đã thanh toán, đang chờ xuất vé", status: ORDER_STATUS.paid, offer: offerFor("VJ", "DAD", "HAN", 15, null), passengers: [ADULT_1], contactName: "Nguyễn Văn An", holdMs: 2 * HOUR, paidAgoMs: 45 * MIN, emails: ["hold", "paid"] },
    { label: "Đang xuất vé", status: ORDER_STATUS.issuing, offer: offerFor("1A", "HAN", "SGN", 10, null, 1, 0, 0, 2), passengers: [ADULT_2], contactName: "Trần Thị Bích Ngọc", holdMs: 2 * HOUR, paidAgoMs: 3 * MIN, emails: ["hold", "paid"] },
    { label: "Đã xuất vé (khứ hồi, gia đình)", status: ORDER_STATUS.issued, offer: offerFor("VJ", "SGN", "PQC", 30, 34, 2, 1), passengers: [ADULT_1, ADULT_2, CHILD], contactName: "Nguyễn Văn An", holdMs: 2 * HOUR, paidAgoMs: 2 * HOUR, issued: true, emails: ["hold", "paid", "issued"] },
    { label: "Xuất vé lỗi", status: ORDER_STATUS.issueFailed, offer: offerFor("VJ", "HAN", "DAD", 8, null), passengers: [ADULT_1], contactName: "Nguyễn Văn An", holdMs: 2 * HOUR, paidAgoMs: 20 * MIN, lastError: "Hãng từ chối xuất vé (dữ liệu mẫu)", emails: ["hold", "paid"] },
    { label: "Xuất vé chưa rõ kết quả", status: ORDER_STATUS.issueUnknown, offer: offerFor("1A", "SGN", "HAN", 6, null), passengers: [ADULT_2], contactName: "Trần Thị Bích Ngọc", holdMs: 2 * HOUR, paidAgoMs: 15 * MIN, lastError: "Hết thời gian chờ hãng phản hồi (dữ liệu mẫu)", emails: ["hold", "paid"] },
    { label: "Đã nhận tiền nhưng chỗ đã hết hạn, chờ hoàn tiền", status: ORDER_STATUS.refundNeeded, offer: offerFor("VJ", "HAN", "SGN", 4, null, 1, 0, 0, 3), passengers: [ADULT_1], contactName: "Nguyễn Văn An", holdMs: -30 * MIN, paidAgoMs: 10 * MIN, lastError: "Nhận tiền qua mock khi đơn đã hết hạn: cần hoàn tiền", emails: ["hold", "refund"] },
    { label: "Đã xuất vé (quốc tế, nối chuyến)", status: ORDER_STATUS.issued, offer: offerFor("1A", "SGN", "ICN", 40, 47, 1, 0, 0, 1), passengers: [INTL], contactName: "Lê Hoàng Mai", holdMs: 2 * HOUR, paidAgoMs: 5 * HOUR, issued: true, emails: ["hold", "paid", "issued"] },
  ];
}

export async function removeDemo(): Promise<number> {
  const orders = await db().flightOrder.findMany({ where: { code: { startsWith: DEMO_PREFIX } }, select: { id: true } });
  const ids = orders.map((o) => o.id);
  if (!ids.length) return 0;
  await db().emailOutbox.deleteMany({ where: { orderId: { in: ids } } });
  await db().alert.deleteMany({ where: { OR: ids.map((id) => ({ key: { startsWith: `${id}:` } })) } });
  await db().flightOrder.deleteMany({ where: { id: { in: ids } } });
  return ids.length;
}

async function createDemo() {
  const now = Date.now();
  const links: string[] = [];
  const list = specs();
  for (const [i, s] of list.entries()) {
    const code = `${DEMO_PREFIX}${String(i + 1).padStart(2, "0")}`;
    const token = randomBytes(18).toString("base64url");
    const paidAt = s.paidAgoMs !== undefined ? new Date(now - s.paidAgoMs) : null;
    const tickets = s.issued ? mockTickets(s.passengers) : null;
    const order = await db().flightOrder.create({
      data: {
        code,
        status: s.status,
        mode: "mock",
        system: s.offer.system,
        bookingCode: s.status === ORDER_STATUS.holdFailed ? null : `MAU${String(i + 1).padStart(3, "0")}`,
        holdExpiresAt: s.holdMs !== undefined ? new Date(now + s.holdMs) : null,
        totalAmount: s.offer.totalPrice,
        netAmount: s.offer.totalPrice,
        itinerary: { ...s.offer, id: `mau-${i + 1}` } as unknown as Prisma.InputJsonValue,
        contactName: s.contactName,
        contactEmail: CONTACT_EMAIL,
        contactPhone: "0901234567",
        passengers: s.passengers as unknown as Prisma.InputJsonValue,
        isInternal: true,
        accessHash: hashAccess(token),
        accessToken: token,
        lastError: s.lastError ?? null,
        paidAt,
        paidAmount: paidAt ? s.offer.totalPrice : null,
        issuedAt: s.issued || s.status === ORDER_STATUS.issuing ? new Date(now - 60_000) : null,
        tickets: (tickets ?? undefined) as Prisma.InputJsonValue | undefined,
        createdAt: new Date(now - (s.paidAgoMs ?? 0) - 10 * MIN),
      },
    });
    if (paidAt) {
      const p = await db().payment.create({
        data: { orderId: order.id, provider: "mock", amount: s.offer.totalPrice, status: "PAID", paidAt },
      });
      await db().payment.update({ where: { id: p.id }, data: { providerTxnId: `MOCK${p.seq}`, raw: { mock: true } } });
    }
    for (const kind of s.emails) await enqueueOrderEmail(db(), order.id, kind);
    links.push(`${code}  ${s.label}\n         ${appUrl()}/ve-may-bay/don/${code}?t=${token}`);
  }
  // Không bao giờ gửi email đơn mẫu ra ngoài, kể cả sau khi đã cấu hình Resend.
  await db().emailOutbox.updateMany({
    where: { order: { code: { startsWith: DEMO_PREFIX } }, status: "PENDING" },
    data: { status: "LOGGED" },
  });
  // Ghi nhận ngay cảnh báo của đơn mẫu (chỉ ghi log), để sau này không gửi lên Telegram.
  await queueAnomalyAlerts();
  const ids = (await db().flightOrder.findMany({ where: { code: { startsWith: DEMO_PREFIX } }, select: { id: true } })).map((o) => o.id);
  await db().alert.updateMany({
    where: { status: "PENDING", OR: ids.map((id) => ({ key: { startsWith: `${id}:` } })) },
    data: { status: "LOGGED" },
  });
  return links;
}

async function main() {
  const removed = await removeDemo();
  if (removed) console.log(`Đã xóa ${removed} đơn mẫu cũ.`);
  if (process.argv.includes("--xoa")) return;
  const links = await createDemo();
  console.log(`Đã tạo ${links.length} đơn mẫu (mã ${DEMO_PREFIX}xx, đơn nội bộ, dữ liệu mẫu):\n`);
  console.log(links.join("\n"));
  console.log(`\nXem email và cảnh báo: ${appUrl()}/quan-tri/hop-thu`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
