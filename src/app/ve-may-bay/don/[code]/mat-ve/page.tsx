import type { Metadata } from "next";
import { Suspense } from "react";
import { ETicket } from "@/components/flights/ETicket";
import { hashAccess } from "@/lib/booking/orders";
import { db } from "@/lib/db";
import { getBusinessInfo } from "@/lib/site/business";

export const metadata: Metadata = { title: "Vé điện tử", robots: { index: false } };

export default function CustomerETicketPage(props: PageProps<"/ve-may-bay/don/[code]/mat-ve">) {
  return (
    <main className="flex-1">
      <Suspense fallback={<p className="p-6 text-muted">Đang tải vé...</p>}>
        <CustomerETicket {...props} />
      </Suspense>
    </main>
  );
}

async function CustomerETicket({ params, searchParams }: PageProps<"/ve-may-bay/don/[code]/mat-ve">) {
  const { code } = await params;
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t : "";
  const order = await db().flightOrder.findUnique({ where: { code } });
  if (!order || !token || hashAccess(token) !== order.accessHash) {
    return <p className="p-6 text-muted">Không tìm thấy đơn. Kiểm tra lại đường link trong email.</p>;
  }
  const back = `/ve-may-bay/don/${order.code}?t=${encodeURIComponent(token)}`;
  if (order.status !== "ISSUED") return <p className="p-6 text-muted">Đơn chưa xuất vé. <a href={back} className="underline">Về trang đơn</a></p>;
  const showPrice = sp.gia === "1";
  const self = `/ve-may-bay/don/${order.code}/mat-ve?t=${encodeURIComponent(token)}`;
  return <ETicket order={order} business={await getBusinessInfo()} showPrice={showPrice} toggleHref={showPrice ? self : `${self}&gia=1`} backHref={back} />;
}
