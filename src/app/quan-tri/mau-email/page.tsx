import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/ActionForm";
import { requireAdmin } from "@/lib/auth";
import { DEFAULT_FOOTER, EMAIL_LAYOUT_MAX, getEmailLayout } from "@/lib/email/layout";
import { renderOrderEmail, type OrderForEmail } from "@/lib/email/templates";
import { saveLayout } from "./actions";

export const metadata: Metadata = { title: "Mẫu email khách", robots: { index: false } };

const SAMPLE: OrderForEmail = {
  code: "TVNMAU999",
  bookingCode: "ABC123",
  holdExpiresAt: null,
  totalAmount: 1_850_000,
  contactName: "Nguyễn Văn An",
  itinerary: {
    journeys: [
      { leg: 1, from: "HAN", to: "SGN", departAt: "2027-01-05T07:00:00", arriveAt: "2027-01-05T09:10:00", carriers: ["VN"], flightNumbers: ["VN213"], fareClass: "E", handBaggage: "10kg", freeBaggage: "23kg" },
    ],
  },
  passengers: [{ surname: "NGUYEN", givenName: "VAN AN", type: "ADT" }],
  tickets: [{ ticketNumber: "7382100000001", surname: "NGUYEN", givenName: "VAN AN" }],
};

export default function EmailLayoutPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
      <Link href="/quan-tri" className="text-sm underline">← Quản trị</Link>
      <h1 className="mt-2 text-2xl font-semibold">Mẫu email khách</h1>
      <p className="mt-1 text-sm text-muted">
        Đầu và chân dùng chung cho mọi email gửi khách (giữ chỗ, thanh toán, vé điện tử, nhắc chuyến bay, đổi/hoàn). Phần nội dung đơn do hệ thống điền.
      </p>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <Editor />
      </Suspense>
    </main>
  );
}

async function Editor() {
  const admin = await requireAdmin({ can: "system" });
  const layout = await getEmailLayout();
  const owner = admin.role === "owner";
  const preview = renderOrderEmail("issued", SAMPLE, "https://vi-du/don", { layout, eticketLink: "https://vi-du/mat-ve" });
  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <ActionForm action={saveLayout} className="space-y-3 text-sm">
        <label className="block">
          Đầu email (tên thương hiệu, khẩu hiệu; để trống = không có)
          <textarea name="header" defaultValue={layout.header} rows={3} maxLength={EMAIL_LAYOUT_MAX} disabled={!owner}
            className="mt-1 block w-full rounded border border-black/15 px-2 py-1" />
        </label>
        <label className="block">
          Chân email (hotline, địa chỉ, giờ hỗ trợ; để trống = “{DEFAULT_FOOTER}”)
          <textarea name="footer" defaultValue={layout.footer} rows={6} maxLength={EMAIL_LAYOUT_MAX} disabled={!owner}
            className="mt-1 block w-full rounded border border-black/15 px-2 py-1" />
        </label>
        <p className="text-xs text-muted">Chữ thường, không nhận HTML. Xuống dòng giữ nguyên; dòng trống tách đoạn.</p>
        {owner ? <button className="rounded bg-brand px-3 py-1 text-white">Lưu</button> : <p className="text-muted">Chỉ tài khoản chủ được sửa.</p>}
      </ActionForm>
      <section>
        <h2 className="text-sm font-semibold">Xem trước: email vé điện tử</h2>
        <p className="text-xs text-muted">Tiêu đề: {preview.subject}</p>
        <iframe title="Xem trước email" srcDoc={preview.html} sandbox="" className="mt-2 h-[560px] w-full rounded border border-black/10 bg-white" />
      </section>
    </div>
  );
}
