"use client";

import { useState } from "react";

export function PayButtons({ code, token, providers }: { code: string; token: string; providers: { id: string; label: string }[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pay(provider: string) {
    setBusy(provider);
    setError(null);
    try {
      const res = await fetch("/api/payments/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code, token, provider }),
      });
      const data = await res.json();
      if (res.ok && data.url) {
        window.location.assign(data.url);
        return;
      }
      setError(data.error ?? "Không tạo được thanh toán.");
    } catch {
      setError("Mất kết nối, vui lòng thử lại.");
    }
    setBusy(null);
  }

  return (
    <div className="mt-3 grid gap-2 sm:max-w-md">
      {providers.map((p) => (
        <button
          key={p.id}
          onClick={() => pay(p.id)}
          disabled={busy !== null}
          className="rounded bg-brand px-4 py-2 text-left text-white disabled:opacity-60"
        >
          {busy === p.id ? "Đang chuyển tới cổng thanh toán..." : p.label}
        </button>
      ))}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
