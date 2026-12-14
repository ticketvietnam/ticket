import type { Metadata } from "next";
import { SiloShell } from "@/components/SiloShell";

export const metadata: Metadata = { title: "Vé máy bay" };

export default function FlightsPage() {
  return (
    <SiloShell slug="ve-may-bay">
      <h1 className="text-2xl font-semibold">Vé máy bay</h1>
      <p className="mt-2 text-muted">Tìm chuyến bay nội địa và quốc tế.</p>
      <form className="mt-6 grid gap-3 rounded-lg border border-black/10 p-4 sm:grid-cols-4">
        <input className="rounded border border-black/15 px-3 py-2" placeholder="Điểm đi (VD: HAN)" disabled />
        <input className="rounded border border-black/15 px-3 py-2" placeholder="Điểm đến (VD: SGN)" disabled />
        <input className="rounded border border-black/15 px-3 py-2" type="date" disabled />
        <button className="rounded bg-brand px-3 py-2 text-white opacity-60" disabled>
          Tìm chuyến
        </button>
      </form>
      <p className="mt-3 text-sm text-muted">Đang kết nối hệ thống đặt chỗ. Tính năng tìm chuyến sẽ mở sớm.</p>
    </SiloShell>
  );
}
