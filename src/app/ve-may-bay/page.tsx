import type { Metadata } from "next";
import { Suspense } from "react";
import { SiloShell } from "@/components/SiloShell";
import { FlightSearch } from "@/components/flights/FlightSearch";

export const metadata: Metadata = { title: "Vé máy bay" };

export default function FlightsPage() {
  return (
    <SiloShell slug="ve-may-bay">
      <h1 className="text-2xl font-semibold">Vé máy bay</h1>
      <p className="mt-2 text-muted">Tìm chuyến bay nội địa và quốc tế.</p>
      <Suspense fallback={<div className="mt-6 h-48 animate-pulse rounded-lg border border-black/10" />}>
        <FlightSearch />
      </Suspense>
    </SiloShell>
  );
}
