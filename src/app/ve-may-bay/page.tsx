import type { Metadata } from "next";
import { Suspense } from "react";
import { SiloShell } from "@/components/SiloShell";
import { FlightSearch } from "@/components/flights/FlightSearch";
import { PopularRoutes } from "@/components/flights/PopularRoutes";

export const metadata: Metadata = {
  title: "Vé máy bay",
  description: "Tìm và đặt vé máy bay nội địa, quốc tế. Giữ chỗ trước, thanh toán VNPay hoặc VietQR, nhận vé điện tử qua email.",
};

const POINTS = ["Giá lấy trực tiếp từ hệ thống đặt chỗ", "Giữ chỗ trước, thanh toán sau ít phút", "Vé điện tử gửi qua email"];

export default function FlightsPage() {
  return (
    <SiloShell slug="ve-may-bay">
      <h1 className="text-2xl font-semibold sm:text-3xl">Vé máy bay</h1>
      <p className="mt-2 text-muted">Tìm chuyến bay nội địa và quốc tế.</p>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
        {POINTS.map((p) => (
          <li key={p} className="before:mr-1.5 before:text-brand before:content-['✓']">
            {p}
          </li>
        ))}
      </ul>
      <Suspense fallback={<div className="mt-6 h-48 animate-pulse rounded-lg border border-black/10" />}>
        <FlightSearch />
      </Suspense>
      <PopularRoutes />
    </SiloShell>
  );
}
