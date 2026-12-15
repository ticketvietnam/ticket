import type { Metadata } from "next";
import { Suspense } from "react";
import { ETicket } from "@/components/flights/ETicket";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { getBusinessInfo } from "@/lib/site/business";

export const metadata: Metadata = { title: "Mặt vé", robots: { index: false } };

export default function AdminETicketPage(props: PageProps<"/quan-tri/don-hang/[code]/mat-ve">) {
  return (
    <main className="flex-1">
      <Suspense fallback={<p className="p-6 text-muted">Đang tải vé...</p>}>
        <AdminETicket {...props} />
      </Suspense>
    </main>
  );
}

/** Nhân viên in vé cho khách tại quầy hoặc gửi PDF qua Zalo; giá ẩn mặc định như phía khách. */
async function AdminETicket({ params, searchParams }: PageProps<"/quan-tri/don-hang/[code]/mat-ve">) {
  await requireAdmin();
  const { code } = await params;
  const sp = await searchParams;
  const order = await db().flightOrder.findUnique({ where: { code } });
  const back = `/quan-tri/don-hang/${code}`;
  if (!order) return <p className="p-6 text-muted">Không có đơn {code}.</p>;
  if (!Array.isArray(order.tickets) || order.tickets.length === 0) {
    return <p className="p-6 text-muted">Đơn chưa có số vé. <a href={back} className="underline">Về đơn</a></p>;
  }
  const showPrice = sp.gia === "1";
  const self = `/quan-tri/don-hang/${order.code}/mat-ve`;
  return <ETicket order={order} business={await getBusinessInfo()} showPrice={showPrice} toggleHref={showPrice ? self : `${self}?gia=1`} backHref={back} />;
}
