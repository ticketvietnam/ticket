import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/site/Logo";
import { HotlineLink, SiteFooter } from "@/components/site/SiteFooter";
import { otherSilos, SILOS, type Silo } from "@/lib/silos";

/**
 * Khung chung của một phân hệ: đầu trang riêng, nội dung, dải liên kết nhỏ ở cuối trang.
 * `hero`: dải màu thương hiệu dưới đầu trang; phần nội dung đầu tiên (ô tìm) đè lên mép dưới của nó.
 */
export function SiloShell({ slug, hero, children }: { slug: Silo["slug"]; hero?: React.ReactNode; children: React.ReactNode }) {
  const silo = SILOS.find((s) => s.slug === slug)!;
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-black/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link href={`/${silo.slug}`} aria-label={`ticketvietnam ${silo.name}`}>
            <Logo suffix={silo.name} />
          </Link>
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
      {hero && (
        <section className="bg-brand text-white">
          <div className="mx-auto max-w-5xl px-4 pt-5 pb-14 sm:pt-10 sm:pb-20">{hero}</div>
        </section>
      )}
      <main className={`mx-auto w-full max-w-5xl flex-1 px-4 ${hero ? "-mt-11 pb-8 sm:-mt-14" : "py-8"}`}>{children}</main>
      <SiloFooter current={slug} />
    </>
  );
}

export function SiloFooter({ current }: { current: Silo["slug"] }) {
  return (
    <SiteFooter>
      <nav aria-label="Phân hệ khác" className="mx-auto flex max-w-5xl flex-wrap gap-x-6 gap-y-2 px-4 pt-4 text-sm text-muted">
        <span>Xem thêm:</span>
        {otherSilos(current).map((s) => (
          <Link key={s.slug} href={`/${s.slug}`} className="hover:text-brand">
            {s.name}
          </Link>
        ))}
      </nav>
    </SiteFooter>
  );
}
