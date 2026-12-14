import Link from "next/link";
import { Logo } from "@/components/site/Logo";
import { SiteFooter } from "@/components/site/SiteFooter";
import { LEGAL_UPDATED } from "@/lib/site/legal";
import { SILOS } from "@/lib/silos";

/** Khung chung các trang pháp lý: không thuộc phân hệ nào. */
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-black/10">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link href="/" aria-label="Trang chủ ticketvietnam">
            <Logo />
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <article className="legal space-y-3 text-[15px] leading-relaxed">{children}</article>
        <p className="mt-8 text-xs text-muted">Cập nhật lần cuối: {LEGAL_UPDATED}</p>
      </main>
      <SiteFooter>
        <nav aria-label="Phân hệ" className="mx-auto flex max-w-5xl flex-wrap gap-x-6 gap-y-2 px-4 pt-4 text-sm text-muted">
          {SILOS.map((s) => (
            <Link key={s.slug} href={`/${s.slug}`} className="hover:text-brand">
              {s.name}
            </Link>
          ))}
        </nav>
      </SiteFooter>
    </>
  );
}
