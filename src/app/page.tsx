import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/site/Logo";
import { HotlineLink, SiteFooter } from "@/components/site/SiteFooter";
import { SILOS } from "@/lib/silos";

const ICON: Record<string, string> = { "ve-may-bay": "✈️", "du-thuyen": "🛳️", "tham-quan": "🎟️" };
const STATUS: Record<string, string> = { "ve-may-bay": "Đặt ngay", "du-thuyen": "Sắp ra mắt", "tham-quan": "Sắp ra mắt" };

const PROMISES = [
  { title: "Giá minh bạch", text: "Tổng tiền hiện rõ trước khi thanh toán. Hãng đổi giá lúc giữ chỗ thì bạn được báo và xác nhận lại." },
  { title: "Thanh toán an toàn", text: "Thanh toán qua cổng VNPay hoặc chuyển khoản VietQR, có xác nhận tự động." },
  { title: "Theo dõi đơn mọi lúc", text: "Tra cứu đơn bằng mã đơn và email, gửi yêu cầu đổi/hoàn vé trực tuyến." },
];

export default function Home() {
  return (
    <>
      <header className="border-b border-black/10">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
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
        <section className="bg-gradient-to-b from-brand/10 to-transparent">
          <div className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
            <h1 className="max-w-2xl text-3xl font-semibold sm:text-4xl">Đặt vé đi lại và vui chơi tại Việt Nam, giá minh bạch</h1>
            <p className="mt-3 max-w-xl text-muted">
              Vé máy bay nội địa và quốc tế, du thuyền và vé tham quan. Chọn loại vé bạn cần để bắt đầu.
            </p>
            <ul className="mt-8 grid gap-4 sm:grid-cols-3">
              {SILOS.map((s) => (
                <li key={s.slug}>
                  <Link
                    href={`/${s.slug}`}
                    className="group flex h-full flex-col rounded-xl border border-black/10 bg-white p-5 shadow-sm transition hover:border-brand hover:shadow"
                  >
                    <span className="text-3xl" aria-hidden="true">{ICON[s.slug]}</span>
                    <span className="mt-3 block text-lg font-semibold">{s.name}</span>
                    <span className="mt-1 block flex-1 text-sm text-muted">{s.tagline}</span>
                    <span className="mt-4 text-sm font-medium text-brand group-hover:underline">{STATUS[s.slug]} →</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <section className="mx-auto grid max-w-5xl gap-6 px-4 py-10 sm:grid-cols-3">
          {PROMISES.map((p) => (
            <div key={p.title}>
              <h2 className="font-semibold">{p.title}</h2>
              <p className="mt-1 text-sm text-muted">{p.text}</p>
            </div>
          ))}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
