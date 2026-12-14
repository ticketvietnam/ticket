import Link from "next/link";
import { Logo } from "@/components/site/Logo";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-20 text-center">
      <Link href="/" aria-label="Trang chủ ticketvietnam">
        <Logo />
      </Link>
      <h1 className="mt-8 text-2xl font-semibold">Không tìm thấy trang</h1>
      <p className="mt-2 text-muted">Đường dẫn có thể đã đổi hoặc gõ nhầm.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3 text-sm">
        <Link href="/ve-may-bay" className="rounded bg-brand px-4 py-2 text-white">Tìm vé máy bay</Link>
        <Link href="/tra-cuu-don" className="rounded border border-black/15 px-4 py-2">Tra cứu đơn</Link>
        <Link href="/" className="rounded border border-black/15 px-4 py-2">Trang chủ</Link>
      </div>
    </main>
  );
}
