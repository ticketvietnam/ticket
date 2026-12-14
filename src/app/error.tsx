"use client";

import Link from "next/link";

/** Lỗi bất ngờ khi dựng trang. Lỗi đã được báo về Telegram qua instrumentation (mã digest). */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = typeof error === "object" && error !== null && "digest" in error ? String((error as { digest: unknown }).digest) : null;
  return (
    <main role="alert" className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-20 text-center">
      <h1 className="text-2xl font-semibold">Có lỗi xảy ra</h1>
      <p className="mt-2 text-muted">
        Hệ thống gặp sự cố khi tải trang này. Đơn hàng và thanh toán của bạn không bị ảnh hưởng. Bạn thử lại sau ít giây nhé.
      </p>
      {digest && <p className="mt-2 font-mono text-xs text-muted">Mã lỗi: {digest}</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-3 text-sm">
        <button onClick={() => retry()} className="rounded bg-brand px-4 py-2 text-white">
          Thử lại
        </button>
        <Link href="/" className="rounded border border-black/15 px-4 py-2">Trang chủ</Link>
      </div>
    </main>
  );
}
