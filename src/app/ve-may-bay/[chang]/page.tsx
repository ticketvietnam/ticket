import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SiloShell } from "@/components/SiloShell";
import { FlightSearch } from "@/components/flights/FlightSearch";
import { RouteLinks } from "@/components/flights/RouteLinks";
import {
  distanceKm,
  estimatedMinutes,
  findRoute,
  minutesLabel,
  relatedRoutes,
  routeFaq,
  routeJsonLd,
  routePath,
  ROUTES,
} from "@/lib/flights/routes";
import { siteUrl } from "@/lib/site/url";

export function generateStaticParams() {
  return ROUTES.map((r) => ({ chang: r.slug }));
}

export async function generateMetadata({ params }: PageProps<"/ve-may-bay/[chang]">): Promise<Metadata> {
  const r = findRoute((await params).chang);
  if (!r) return {};
  const title = `Vé máy bay ${r.from.city} đi ${r.to.city}`;
  return {
    title,
    description: `Đặt vé máy bay ${r.from.city} (${r.from.code}) đi ${r.to.city} (${r.to.code}): so giá các hãng, giữ chỗ trước, thanh toán VNPay hoặc VietQR, nhận vé điện tử qua email.`,
    alternates: { canonical: routePath(r) },
    openGraph: { title, url: routePath(r) },
  };
}

export default async function RoutePage({ params }: PageProps<"/ve-may-bay/[chang]">) {
  const r = findRoute((await params).chang);
  if (!r) notFound();
  const km = distanceKm(r.from, r.to);
  const { sameFrom, sameTo, reverse } = relatedRoutes(r);
  const faq = routeFaq(r);
  const base = siteUrl().origin;
  const A = r.from.city;
  const B = r.to.city;

  return (
    <SiloShell
      slug="ve-may-bay"
      hero={
        <>
          <nav aria-label="Đường dẫn" className="mb-2 text-sm text-white/80">
            <Link href="/" className="hover:underline">Trang chủ</Link>
            <span aria-hidden="true"> › </span>
            <Link href="/ve-may-bay" className="hover:underline">Vé máy bay</Link>
            <span aria-hidden="true"> › </span>
            <span aria-current="page">{A} đi {B}</span>
          </nav>
          <h1 className="text-2xl font-bold sm:text-4xl">Vé máy bay {A} đi {B}</h1>
          <p className="mt-1 text-sm text-white/85 sm:text-base">
            {r.from.name} ({r.from.code}) → {r.to.name} ({r.to.code})
            {km ? ` · khoảng ${km.toLocaleString("vi-VN")} km` : ""}
          </p>
        </>
      }
    >
      <Suspense fallback={<div className="h-56 animate-pulse rounded-2xl bg-white shadow-lg ring-1 ring-black/5" />}>
        <FlightSearch resultsPath="/ve-may-bay" initial={{ from: r.from.code, to: r.to.code }} />
      </Suspense>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Thông tin chặng bay</h2>
        <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Sân bay đi</dt>
            <dd className="font-medium">{r.from.name}, {A} ({r.from.code})</dd>
          </div>
          <div>
            <dt className="text-muted">Sân bay đến</dt>
            <dd className="font-medium">{r.to.name}, {B} ({r.to.code})</dd>
          </div>
          {km && (
            <>
              <div>
                <dt className="text-muted">Khoảng cách đường bay</dt>
                <dd className="font-medium">Khoảng {km.toLocaleString("vi-VN")} km</dd>
              </div>
              <div>
                <dt className="text-muted">Thời gian bay thẳng</dt>
                <dd className="font-medium">Khoảng {minutesLabel(estimatedMinutes(km))} (ước tính)</dd>
              </div>
            </>
          )}
        </dl>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted">
          Chọn ngày bay và số hành khách ở ô tìm phía trên để xem các chuyến {A} đi {B} còn chỗ, giờ bay, hành lý và điều kiện vé
          của từng hãng. Bạn giữ chỗ trước, thanh toán trong thời hạn giữ chỗ, vé điện tử được gửi về email sau khi hãng xuất vé.
          {reverse && (
            <>
              {" "}Cần chiều ngược lại? Xem{" "}
              <Link href={routePath(reverse)} className="text-brand hover:underline">
                vé máy bay {B} đi {A}
              </Link>
              .
            </>
          )}
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Câu hỏi thường gặp</h2>
        <div className="mt-4 divide-y divide-black/10 rounded-xl border border-black/10 bg-white">
          {faq.map((f) => (
            <details key={f.q} className="group px-4 py-3">
              <summary className="cursor-pointer list-none font-medium marker:hidden">
                <span className="flex items-center justify-between gap-3">
                  {f.q}
                  <span aria-hidden="true" className="text-muted transition group-open:rotate-45">+</span>
                </span>
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <RouteLinks title={`Chặng bay khác từ ${A}`} routes={sameFrom} label="to" />
      <RouteLinks title={`Chặng bay khác đến ${B}`} routes={sameTo} label="from" />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(routeJsonLd(r, base)).replace(/</g, "\\u003c") }}
      />
    </SiloShell>
  );
}
