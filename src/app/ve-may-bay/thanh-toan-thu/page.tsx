import type { Metadata } from "next";
import { Suspense } from "react";
import { SiloShell } from "@/components/SiloShell";
import { vnd } from "@/components/flights/format";
import { hashAccess } from "@/lib/booking/orders";
import { db } from "@/lib/db";
import { mockPaymentResult } from "./actions";

export const metadata: Metadata = { title: "Cổng thanh toán thử", robots: { index: false } };

/** Cổng thanh toán giả lập cho đơn dữ liệu mẫu: chọn kết quả để thử đủ các trạng thái sau thanh toán. */
export default function MockGatewayPage(props: PageProps<"/ve-may-bay/thanh-toan-thu">) {
  return (
    <SiloShell slug="ve-may-bay">
      <Suspense fallback={<p className="text-muted">Đang tải...</p>}>
        <Gateway {...props} />
      </Suspense>
    </SiloShell>
  );
}

async function Gateway({ searchParams }: PageProps<"/ve-may-bay/thanh-toan-thu">) {
  const sp = await searchParams;
  const p = typeof sp.p === "string" ? sp.p : "";
  const o = typeof sp.o === "string" ? sp.o : "";
  const t = typeof sp.t === "string" ? sp.t : "";
  const seq = Number(p);
  const payment = Number.isInteger(seq) && seq > 0
    ? await db().payment.findUnique({ where: { seq }, include: { order: true } })
    : null;
  if (!payment || payment.provider !== "mock" || payment.order.code !== o || hashAccess(t) !== payment.order.accessHash) {
    return <p className="text-muted">Không tìm thấy giao dịch thử.</p>;
  }

  const choices = [
    { value: "thanh-cong", label: "Thanh toán thành công", cls: "bg-green-600" },
    { value: "that-bai", label: "Thanh toán thất bại", cls: "bg-red-600" },
    { value: "huy", label: "Khách hủy thanh toán", cls: "bg-gray-500" },
  ];

  return (
    <section className="mx-auto max-w-md rounded-lg border border-black/10 p-6">
      <p className="rounded bg-amber-50 p-2 text-sm text-amber-800">
        Cổng thanh toán thử. Không có tiền thật, chọn kết quả muốn thử.
      </p>
      <h1 className="mt-4 text-xl font-semibold">Đơn {payment.order.code}</h1>
      <p className="mt-1 text-sm text-muted">Giao dịch #{payment.seq}</p>
      <p className="mt-3 text-2xl font-semibold text-brand">{vnd.format(payment.amount)}</p>
      {payment.status !== "PENDING" ? (
        <p className="mt-4 text-sm">Giao dịch này đã kết thúc ({payment.status}).</p>
      ) : (
        <form action={mockPaymentResult} className="mt-5 grid gap-2">
          <input type="hidden" name="p" value={p} />
          <input type="hidden" name="o" value={o} />
          <input type="hidden" name="t" value={t} />
          {choices.map((c) => (
            <button key={c.value} name="ketqua" value={c.value} className={`rounded px-4 py-2 text-white ${c.cls}`}>
              {c.label}
            </button>
          ))}
        </form>
      )}
    </section>
  );
}
