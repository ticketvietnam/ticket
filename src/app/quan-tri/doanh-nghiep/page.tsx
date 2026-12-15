import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { BUSINESS_FIELDS, businessKey, getBusinessInfo, missingBusinessFields } from "@/lib/site/business";
import { saveBusinessInfo } from "../actions";

export const metadata: Metadata = { title: "Thông tin doanh nghiệp", robots: { index: false } };

export default function BusinessAdminPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
      <Link href="/quan-tri" className="text-sm underline">
        ← Quản trị
      </Link>
      <h1 className="mt-2 text-2xl font-semibold">Thông tin doanh nghiệp</h1>
      <p className="mt-1 text-sm text-muted">
        Hiện ở trang Thông tin doanh nghiệp và các trang pháp lý. Bắt buộc công khai với website thương mại điện tử.
      </p>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <BusinessForm />
      </Suspense>
    </main>
  );
}

async function BusinessForm() {
  const admin = await requireAdmin({ can: "system" });
  const info = await getBusinessInfo();
  const missing = missingBusinessFields(info);
  const owner = admin.role === "owner";
  return (
    <>
      {missing.length > 0 && (
        <p className="mt-4 rounded bg-amber-50 p-2 text-sm text-amber-800">Còn thiếu: {missing.join(", ")}.</p>
      )}
      <form action={saveBusinessInfo} className="mt-4 space-y-3 text-sm">
        {BUSINESS_FIELDS.map((f) => (
          <label key={f.name} className="block">
            {f.label}
            <input
              name={businessKey(f.name)}
              defaultValue={info[f.name]}
              disabled={!owner}
              maxLength={300}
              className="mt-1 block w-full rounded border border-black/15 px-2 py-1"
            />
          </label>
        ))}
        {owner ? (
          <button className="rounded bg-brand px-3 py-1 text-white">Lưu</button>
        ) : (
          <p className="text-muted">Chỉ tài khoản chủ được sửa.</p>
        )}
      </form>
    </>
  );
}
