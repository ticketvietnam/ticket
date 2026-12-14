import Link from "next/link";
import { LegalLinks } from "@/components/site/LegalLinks";
import { SILOS } from "@/lib/silos";

export default function Home() {
  return (
    <>
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12">
      <h1 className="text-3xl font-semibold">ticketvietnam</h1>
      <p className="mt-2 text-muted">Chọn loại vé bạn cần.</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-3">
        {SILOS.map((s) => (
          <li key={s.slug}>
            <Link href={`/${s.slug}`} className="block rounded-lg border border-black/10 p-5 hover:border-brand">
              <span className="block font-semibold">{s.name}</span>
              <span className="mt-1 block text-sm text-muted">{s.tagline}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
    <footer className="border-t border-black/10 pt-4">
      <LegalLinks />
    </footer>
    </>
  );
}
