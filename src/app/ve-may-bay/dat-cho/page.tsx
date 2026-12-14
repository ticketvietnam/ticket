import type { Metadata } from "next";
import { Suspense } from "react";
import { SiloShell } from "@/components/SiloShell";
import { BookingForm } from "@/components/flights/BookingForm";

export const metadata: Metadata = { title: "Thông tin hành khách", robots: { index: false } };

export default function BookingPage() {
  return (
    <SiloShell slug="ve-may-bay">
      <h1 className="text-2xl font-semibold">Thông tin hành khách</h1>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <BookingForm />
      </Suspense>
    </SiloShell>
  );
}
