import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { FlightSearch } from "@/components/flights/FlightSearch";
import { PopularRoutes } from "@/components/flights/PopularRoutes";
import { Logo } from "@/components/site/Logo";
import { HotlineLink, SiteFooter } from "@/components/site/SiteFooter";
import { flagOn } from "@/lib/flag-store";
import { FLAGS } from "@/lib/flags";
import { BOOKING_STEPS, FAQ, faqJsonLd, TRUST_POINTS } from "@/lib/site/home";

export const metadata: Metadata = {
  title: { absolute: "ticketvietnam · Đặt vé máy bay trực tuyến, giữ chỗ trước trả sau" },
  description:
    "Đặt vé máy bay nội địa và quốc tế: so giá các hãng, giữ chỗ trước, thanh toán VNPay hoặc VietQR, nhận vé điện tử qua email.",
  alternates: { canonical: "/" },
};

export default function Home() {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-black/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Logo />
          <nav className="flex items-center gap-4">
            <Suspense>
              <HotlineLink />
            </Suspense>
            <Link href="/tra-cuu-don" className="text-sm text-muted hover:text-brand">
              Tra cứu đơn
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="bg-brand text-white">
          <div className="mx-auto max-w-5xl px-4 pt-6 pb-14 sm:pt-12 sm:pb-20">
            <Suspense>
              <SiloLinks />
            </Suspense>
            <h1 className="text-2xl font-bold sm:text-4xl">Đặt vé máy bay trực tuyến, giữ chỗ trước trả sau</h1>
            <p className="mt-1 text-sm text-white/85 sm:text-base">Vé nội địa và quốc tế. Thanh toán VNPay hoặc VietQR, vé điện tử gửi qua email.</p>
          </div>
        </section>

        <div className="mx-auto -mt-11 max-w-5xl px-4 sm:-mt-14">
          <Suspense fallback={<div className="h-56 animate-pulse rounded-2xl bg-white shadow-lg ring-1 ring-black/5" />}>
            <FlightSearch resultsPath="/ve-may-bay" />
          </Suspense>
        </div>

        <section aria-label="Cam kết" className="mx-auto mt-8 max-w-5xl px-4">
          <ul className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
            {TRUST_POINTS.map((p) => (
              <li key={p.title} className="text-sm">
                <span className="block font-semibold before:mr-1.5 before:text-brand before:content-['✓']">{p.title}</span>
                <span className="mt-0.5 block text-muted">{p.text}</span>
              </li>
            ))}
          </ul>
        </section>

        <div className="mx-auto max-w-5xl px-4">
          <PopularRoutes />
        </div>

        <section className="mt-12 bg-black/[0.03]">
          <div className="mx-auto max-w-5xl px-4 py-10">
            <h2 className="text-xl font-semibold">Đặt vé trong 3 bước</h2>
            <ol className="mt-5 grid gap-5 sm:grid-cols-3">
              {BOOKING_STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand font-bold text-white">{i + 1}</span>
                  <span>
                    <span className="block font-semibold">{s.title}</span>
                    <span className="mt-0.5 block text-sm text-muted">{s.text}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-6 text-sm text-muted">
              Thanh toán qua <b className="text-foreground">VNPay</b> hoặc chuyển khoản <b className="text-foreground">VietQR</b>. Chi tiết ở{" "}
              <Link href="/chinh-sach-thanh-toan" className="text-brand underline">
                chính sách thanh toán và giao vé
              </Link>
              .
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-10">
          <h2 className="text-xl font-semibold">Câu hỏi thường gặp</h2>
          <div className="mt-4 divide-y divide-black/10 rounded-xl border border-black/10">
            {FAQ.map((f) => (
              <details key={f.q} className="group px-4">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 font-medium [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span aria-hidden="true" className="text-muted transition group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="pb-4 text-sm text-muted">{f.a}</p>
              </details>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted">
            Xem thêm{" "}
            <Link href="/chinh-sach-doi-hoan-ve" className="text-brand underline">
              chính sách đổi, hủy và hoàn vé
            </Link>
            .
          </p>
        </section>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd()).replace(/</g, "\\u003c") }} />
      </main>
      <SiteFooter />
    </>
  );
}

/** Đường dẫn sang phân hệ khác, chỉ hiện khi phân hệ đó đã mở bán (bật cờ trong quản trị). */
async function SiloLinks() {
  await connection();
  const [cruise, attraction] = await Promise.all([flagOn(FLAGS.moduleCruise), flagOn(FLAGS.moduleAttraction)]);
  const links = [
    { href: "/du-thuyen", label: "Du thuyền", on: cruise },
    { href: "/tham-quan", label: "Vé tham quan", on: attraction },
  ].filter((l) => l.on);
  if (!links.length) return null;
  return (
    <nav aria-label="Phân hệ" className="mb-4 flex gap-2 text-sm">
      <span className="rounded-full bg-white px-3 py-1 font-semibold text-brand">Vé máy bay</span>
      {links.map((l) => (
        <Link key={l.href} href={l.href} className="rounded-full border border-white/50 px-3 py-1 hover:bg-white/10">
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
