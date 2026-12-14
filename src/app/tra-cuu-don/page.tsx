import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm";
import { SiloShell } from "@/components/SiloShell";
import { lookupOrder } from "./actions";

export const metadata: Metadata = { title: "Tra cứu đơn", robots: { index: false } };

export default function LookupPage() {
  return (
    <SiloShell slug="ve-may-bay">
      <h1 className="text-2xl font-semibold">Tra cứu đơn</h1>
      <p className="mt-1 text-muted">Xem đơn, thanh toán, tải số vé, gửi yêu cầu đổi hoặc hoàn vé.</p>
      <ActionForm action={lookupOrder} className="mt-6 max-w-sm space-y-3 text-sm">
        <label className="block">
          Mã đơn
          <input
            name="code"
            required
            placeholder="TVN..."
            autoComplete="off"
            className="mt-1 block w-full rounded border border-black/15 px-2 py-1 font-mono uppercase"
          />
        </label>
        <label className="block">
          Email người liên hệ
          <input name="email" type="email" required autoComplete="email" className="mt-1 block w-full rounded border border-black/15 px-2 py-1" />
        </label>
        <button className="rounded bg-brand px-4 py-2 text-white">Tra cứu</button>
      </ActionForm>
    </SiloShell>
  );
}
