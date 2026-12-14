import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";
import { SiloShell } from "@/components/SiloShell";

export const metadata: Metadata = { title: "Du thuyền" };

export default function CruisePage() {
  return (
    <SiloShell slug="du-thuyen">
      <ComingSoon name="Du thuyền" />
    </SiloShell>
  );
}
