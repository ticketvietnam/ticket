import type { Metadata } from "next";
import { SiloShell } from "@/components/SiloShell";
import { FlightSearch } from "@/components/flights/FlightSearch";

export const metadata: Metadata = { title: "Vé máy bay" };

export default function FlightsPage() {
  return (
    <SiloShell slug="ve-may-bay">
      <h1 className="text-2xl font-semibold">Vé máy bay</h1>
      <p className="mt-2 text-muted">Tìm chuyến bay nội địa và quốc tế.</p>
      <FlightSearch />
    </SiloShell>
  );
}
