import type { Metadata } from "next";
import { Suspense } from "react";
import { SiloShell } from "@/components/SiloShell";
import { FlightSearch } from "@/components/flights/FlightSearch";
import { PopularRoutes } from "@/components/flights/PopularRoutes";

export const metadata: Metadata = {
  title: "Vé máy bay",
  description: "Tìm và đặt vé máy bay nội địa, quốc tế. Giữ chỗ trước, thanh toán VNPay hoặc VietQR, nhận vé điện tử qua email.",
};

export default function FlightsPage() {
  return (
    <SiloShell
      slug="ve-may-bay"
      hero={
        <>
          <h1 className="text-2xl font-bold sm:text-4xl">Vé máy bay nội địa và quốc tế</h1>
          <p className="mt-1 text-sm text-white/85 sm:text-base">Giữ chỗ trước, thanh toán VNPay hoặc VietQR, vé điện tử gửi qua email</p>
        </>
      }
    >
      <Suspense fallback={<div className="h-56 animate-pulse rounded-2xl bg-white shadow-lg ring-1 ring-black/5" />}>
        <FlightSearch />
      </Suspense>
      <PopularRoutes />
    </SiloShell>
  );
}
