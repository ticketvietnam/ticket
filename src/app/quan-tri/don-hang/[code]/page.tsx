import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { vnd } from "@/components/flights/format";
import { requireAdmin } from "@/lib/auth";
import type { PassengerInput } from "@/lib/booking/passengers";
import { STATUS_LABEL } from "@/lib/booking/orders";
import { db } from "@/lib/db";
import { airlineName } from "@/lib/flights/airlines";
import { AUDIT_LABEL } from "@/lib/ops/audit";
import type { FlightOffer, Ticket } from "@/lib/tripota/types";
import { resendEmail } from "../../actions";
import { OrderActions } from "../OrderActions";
import { can } from "@/lib/admin/roles";

export const metadata: Metadata = { title: "Chi tiết đơn", robots: { index: false } };

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
const when = (d: Date | null | undefined) => (d ? fmt.format(d) : "–");
const PAX: Record<string, string> = { ADT: "Người lớn", CHD: "Trẻ em", INF: "Em bé" };
const EMAIL_STATUS: Record<string, string> = { PENDING: "chờ gửi", SENT: "đã gửi", FAILED: "lỗi", LOGGED: "chỉ ghi log" };
const REQ_KIND: Record<string, string> = { REFUND: "Hoàn vé", CHANGE: "Đổi vé", CORRECTION: "Sửa thông tin", OTHER: "Khác" };
const card = "rounded-lg border border-black/10 p-4";

export default function OrderDetailPage(props: PageProps<"/quan-tri/don-hang/[code]">) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <p className="text-sm">
        <Link href="/quan-tri/don-hang" className="underline">← Đơn vé máy bay</Link>
      </p>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <Detail params={props.params} />
      </Suspense>
    </main>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-t border-black/5 py-1 first:border-t-0">
      <dt className="text-muted">{k}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

async function Detail({ params }: { params: PageProps<"/quan-tri/don-hang/[code]">["params"] }) {
  const admin = await requireAdmin();
  const owner = admin.role === "owner";
  const ops = can(admin, "ops");
  const finance = can(admin, "finance");
  const { code } = await params;
  const o = await db().flightOrder.findUnique({
    where: { code: code.toUpperCase() },
    include: {
      payments: { orderBy: { createdAt: "asc" } },
      emails: { orderBy: { createdAt: "asc" } },
      serviceRequests: { orderBy: { createdAt: "asc" } },
      refunds: { orderBy: { createdAt: "asc" } },
      invoice: true,
    },
  });
  if (!o) notFound();

  const targets = [o.id, o.code, ...o.emails.map((e) => e.id), ...o.serviceRequests.map((r) => r.id), ...(o.invoice ? [o.invoice.id] : [])];
  const history = await db().auditLog.findMany({ where: { target: { in: targets } }, orderBy: { createdAt: "asc" }, take: 200 });

  const offer = o.itinerary as unknown as FlightOffer;
  const pax = o.passengers as unknown as PassengerInput[];
  const tickets = (o.tickets ?? []) as unknown as Ticket[];
  const fee = o.feeRule as { name?: string } | null;

  // Dòng thời gian: mốc của đơn + nhật ký thao tác của nhân viên.
  const events: { at: Date; who: string; what: string }[] = [
    { at: o.createdAt, who: o.isInternal ? "nhân viên" : "khách", what: "Tạo đơn, giữ chỗ" },
    ...(o.paidAt ? [{ at: o.paidAt, who: "cổng thanh toán", what: `Đã thu ${vnd.format(o.paidAmount ?? 0)}` }] : []),
    ...(o.issuedAt ? [{ at: o.issuedAt, who: "hệ thống", what: "Xuất vé" }] : []),
    ...history.map((h) => ({ at: h.createdAt, who: h.actor, what: AUDIT_LABEL[h.action] ?? h.action })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());

  return (
    <>
      <div className="mt-2 flex flex-wrap items-baseline gap-3">
        <h1 className="font-mono text-2xl font-semibold">{o.code}</h1>
        <span className="rounded-full bg-black/5 px-2 py-0.5 text-sm">{STATUS_LABEL[o.status] ?? o.status}</span>
        {o.mode === "mock" && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-sm text-amber-800">dữ liệu mẫu</span>}
        {o.isInternal && <span className="rounded-full bg-black/5 px-2 py-0.5 text-sm">nội bộ</span>}
        <span className="ml-auto flex gap-4 text-sm">
          {Array.isArray(o.tickets) && o.tickets.length > 0 && (
            <Link href={`/quan-tri/don-hang/${o.code}/mat-ve`} className="underline">In mặt vé</Link>
          )}
          {o.accessToken && (
            <Link href={`/ve-may-bay/don/${o.code}?t=${encodeURIComponent(o.accessToken)}`} target="_blank" className="underline">
              Xem như khách
            </Link>
          )}
        </span>
      </div>
      {o.lastError && <p className="mt-2 rounded bg-red-50 p-2 text-sm text-red-800">{o.lastError}</p>}
      <div className="mt-3 flex flex-wrap gap-3 text-sm">
        <OrderActions o={o} owner={owner} ops={ops} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <section className={`${card} lg:col-span-2`}>
          <h2 className="font-semibold">Hành trình</h2>
          <p className="mt-1 text-sm text-muted">
            Hệ {o.system} · PNR <span className="font-mono">{o.bookingCode ?? "chưa có"}</span> · giữ tới {when(o.holdExpiresAt)}
          </p>
          <table className="mt-2 w-full text-left text-sm">
            <thead className="text-muted">
              <tr><th className="py-1">Chiều</th><th>Chặng</th><th>Chuyến</th><th>Khởi hành</th><th>Hạng</th><th>Hành lý</th></tr>
            </thead>
            <tbody>
              {offer.journeys.map((j) => (
                <tr key={j.leg} className="border-t border-black/10">
                  <td className="py-1">{j.leg === 2 ? "Về" : "Đi"}</td>
                  <td>{j.from} → {j.to}</td>
                  <td>{j.carriers.map(airlineName).join(", ")} {j.flightNumbers.join(", ")}</td>
                  <td>{j.departAt.slice(0, 16).replace("T", " ")}</td>
                  <td>{j.fareClass ?? ""}</td>
                  <td>{[j.handBaggage, j.freeBaggage].filter(Boolean).join(" · ")}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h2 className="mt-6 font-semibold">Hành khách và vé</h2>
          <table className="mt-2 w-full text-left text-sm">
            <thead className="text-muted">
              <tr><th className="py-1">#</th><th>Họ tên</th><th>Loại</th><th>Ngày sinh</th><th>Hộ chiếu</th><th>Số vé</th></tr>
            </thead>
            <tbody>
              {pax.map((p, i) => {
                const t = tickets.find((x) => x.surname === p.surname && x.givenName === p.givenName) ?? tickets[i];
                return (
                  <tr key={i} className="border-t border-black/10">
                    <td className="py-1">{i + 1}</td>
                    <td>{p.surname} {p.givenName} ({p.gender === "F" ? "Nữ" : "Nam"})</td>
                    <td>{PAX[p.type] ?? p.type}</td>
                    <td>{p.dateOfBirth ?? ""}</td>
                    <td>{p.passport ? `${p.passport.number} · ${p.passport.national} · hết hạn ${p.passport.expiryDate}` : ""}</td>
                    <td className="font-mono">{t?.ticketNumber ?? ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <div className="space-y-4">
          <section className={card}>
            <h2 className="font-semibold">Tiền</h2>
            <dl className="mt-2 text-sm">
              {finance && (
                <>
                  <Row k="Giá nhập">{o.netAmount === null ? "–" : vnd.format(o.netAmount)}</Row>
                  <Row k="Phí dịch vụ">
                    {vnd.format(o.serviceFee)}
                    {fee?.name && <span className="block text-xs text-muted">{fee.name}</span>}
                  </Row>
                </>
              )}
              <Row k="Tổng khách trả"><strong>{vnd.format(o.totalAmount)}</strong></Row>
              <Row k="Đã thu">{o.paidAmount === null ? "–" : `${vnd.format(o.paidAmount)} · ${when(o.paidAt)}`}</Row>
              <Row k="Đã hoàn">{vnd.format(o.refundedAmount)}</Row>
              {o.issueApprovedBy && <Row k="Duyệt xuất vé">{o.issueApprovedBy}</Row>}
            </dl>
          </section>
          <section className={card}>
            <h2 className="font-semibold">Liên hệ</h2>
            <dl className="mt-2 text-sm">
              <Row k="Tên">{o.contactName}</Row>
              <Row k="SĐT"><a href={`tel:${o.contactPhone}`} className="underline">{o.contactPhone}</a></Row>
              <Row k="Email"><a href={`mailto:${o.contactEmail}`} className="underline">{o.contactEmail}</a></Row>
              <Row k="Đồng ý điều khoản">{when(o.termsAcceptedAt)}</Row>
            </dl>
          </section>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className={card}>
          <h2 className="font-semibold">Thanh toán và hoàn tiền</h2>
          {o.payments.length === 0 && o.refunds.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Chưa có giao dịch.</p>
          ) : (
            <table className="mt-2 w-full text-left text-sm">
              <tbody>
                {o.payments.map((p) => (
                  <tr key={p.id} className="border-t border-black/10 first:border-t-0">
                    <td className="py-1">#{p.seq} {p.provider}</td>
                    <td>{vnd.format(p.amount)}</td>
                    <td>{p.status}</td>
                    <td>{when(p.paidAt ?? p.createdAt)}</td>
                    <td className="font-mono text-xs">{p.providerTxnId ?? ""}</td>
                  </tr>
                ))}
                {o.refunds.map((r) => (
                  <tr key={r.id} className="border-t border-black/10 text-red-800">
                    <td className="py-1">Hoàn {r.method}</td>
                    <td>-{vnd.format(r.amount)}</td>
                    <td>{r.createdBy}</td>
                    <td>{when(r.createdAt)}</td>
                    <td className="font-mono text-xs">{r.reference}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className={card}>
          <h2 className="font-semibold">Hóa đơn điện tử</h2>
          {o.invoice ? (
            <dl className="mt-2 text-sm">
              <Row k="Trạng thái">{o.invoice.status}{o.invoice.needsAdjustment ? " · cần điều chỉnh" : ""}</Row>
              <Row k="Người mua">{o.invoice.buyerName}{o.invoice.buyerTaxCode ? ` · MST ${o.invoice.buyerTaxCode}` : ""}</Row>
              <Row k="Số hóa đơn">{o.invoice.providerInvoiceNo ?? "–"}</Row>
              <Row k="Tiền">{vnd.format(o.invoice.totalAmount)}</Row>
              {o.invoice.lastError && <Row k="Ghi chú">{o.invoice.lastError}</Row>}
            </dl>
          ) : (
            <p className="mt-2 text-sm text-muted">Chưa có (lập sau khi xuất vé).</p>
          )}
          <Link href="/quan-tri/hoa-don" className="mt-2 inline-block text-sm underline">Trang hóa đơn</Link>
        </section>

        <section className={card}>
          <h2 className="font-semibold">Email đã gửi khách</h2>
          {o.emails.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Chưa có.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {o.emails.map((e) => (
                <li key={e.id}>
                  {e.subject ?? e.kind} ·{" "}
                  <span className={e.status === "FAILED" ? "text-red-700" : e.status === "SENT" ? "text-green-700" : "text-muted"}>
                    {EMAIL_STATUS[e.status] ?? e.status}
                  </span>{" "}
                  <span className="text-muted">{when(e.sentAt ?? e.createdAt)}</span>
                  {e.lastError && <span className="block text-xs text-red-700">{e.lastError}</span>}
                  {owner && e.status !== "PENDING" && (
                    <form action={resendEmail} className="ml-1 inline">
                      <input type="hidden" name="emailId" value={e.id} />
                      <button className="text-xs underline">gửi lại</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={card}>
          <h2 className="font-semibold">Yêu cầu đổi/hoàn</h2>
          {o.serviceRequests.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Không có.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {o.serviceRequests.map((r) => (
                <li key={r.id}>
                  {REQ_KIND[r.kind] ?? r.kind} · {r.status} · {when(r.createdAt)}
                  {r.quoteAmount !== null && <> · báo {vnd.format(r.quoteAmount)}</>}
                  <span className="block text-xs text-muted">{r.customerNote}</span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/quan-tri/yeu-cau" className="mt-2 inline-block text-sm underline">Xử lý ở trang Đổi/hoàn vé</Link>
        </section>
      </div>

      <section className={`${card} mt-4`}>
        <h2 className="font-semibold">Lịch sử</h2>
        <ol className="mt-2 space-y-1 text-sm">
          {events.map((e, i) => (
            <li key={i} className="flex gap-3">
              <span className="w-32 shrink-0 text-muted tabular-nums">{fmt.format(e.at)}</span>
              <span>{e.what}</span>
              <span className="ml-auto text-muted">{e.who}</span>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
