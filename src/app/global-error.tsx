"use client";

import "./globals.css";

/** Lỗi ở chính khung trang gốc: tự dựng html/body. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="vi">
      <body className="flex min-h-screen items-center justify-center p-6 text-center">
        <div>
          <h1 className="text-2xl font-semibold">Có lỗi xảy ra</h1>
          <p className="mt-2 text-muted">Hệ thống đang gặp sự cố. Bạn thử lại sau ít phút nhé.</p>
          <button onClick={() => retry()} className="mt-6 rounded bg-brand px-4 py-2 text-white">
            Thử lại
          </button>
        </div>
      </body>
    </html>
  );
}
