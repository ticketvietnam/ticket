import Link from "next/link";
import { LEGAL_PAGES } from "@/lib/site/legal";

/** Dải liên kết pháp lý, dùng ở chân mọi trang công khai. */
export function LegalLinks() {
  return (
    <nav aria-label="Thông tin pháp lý" className="mx-auto flex max-w-5xl flex-wrap gap-x-5 gap-y-1 px-4 pb-4 text-xs text-muted">
      {LEGAL_PAGES.map((p) => (
        <Link key={p.href} href={p.href} className="hover:text-brand">
          {p.title}
        </Link>
      ))}
    </nav>
  );
}
