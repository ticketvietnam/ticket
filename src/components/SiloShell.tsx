import Link from "next/link";
import { LegalLinks } from "@/components/site/LegalLinks";
import { otherSilos, SILOS, type Silo } from "@/lib/silos";

/** Khung chung của một phân hệ: đầu trang riêng, nội dung, dải liên kết nhỏ ở cuối trang. */
export function SiloShell({ slug, children }: { slug: Silo["slug"]; children: React.ReactNode }) {
  const silo = SILOS.find((s) => s.slug === slug)!;
  return (
    <>
      <header className="border-b border-black/10">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link href={`/${silo.slug}`} className="font-semibold">
            ticketvietnam <span className="text-brand">· {silo.name}</span>
          </Link>
          <Link href="/tra-cuu-don" className="text-sm text-muted hover:text-brand">
            Tra cứu đơn
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
      <SiloFooter current={slug} />
    </>
  );
}

export function SiloFooter({ current }: { current: Silo["slug"] }) {
  return (
    <footer className="border-t border-black/10">
      <nav aria-label="Phân hệ khác" className="mx-auto flex max-w-5xl flex-wrap gap-x-6 gap-y-2 px-4 py-4 text-sm text-muted">
        <span>Xem thêm:</span>
        {otherSilos(current).map((s) => (
          <Link key={s.slug} href={`/${s.slug}`} className="hover:text-brand">
            {s.name}
          </Link>
        ))}
      </nav>
      <LegalLinks />
    </footer>
  );
}
