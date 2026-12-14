import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";
import { SiloShell } from "@/components/SiloShell";

export const metadata: Metadata = { title: "Vé tham quan" };

export default function AttractionsPage() {
  return (
    <SiloShell slug="tham-quan">
      <ComingSoon name="Vé tham quan" />
    </SiloShell>
  );
}
