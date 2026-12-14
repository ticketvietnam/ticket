"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import type { FlightOffer } from "@/lib/tripota/types";

type Result = { mode: "live" | "mock"; offers: FlightOffer[]; errors: { system: string; message: string }[] };

const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 });

function todayVN(): string {
  return new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
}

const noSubscribe = () => () => {};

/** Ngày hôm nay (giờ Việt Nam) chỉ tính trên trình duyệt, để trang vẫn dựng tĩnh. */
function useTodayVN(): string {
  return useSyncExternalStore(noSubscribe, todayVN, () => "");
}

function time(iso: string): string {
  return iso.slice(11, 16);
}

function dayLabel(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

function duration(min: number | null): string {
  if (!min) return "";
  return `${Math.floor(min / 60)}g${String(min % 60).padStart(2, "0")}`;
}

export function FlightSearch() {
  const [roundTrip, setRoundTrip] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      from: String(f.get("from") ?? ""),
      to: String(f.get("to") ?? ""),
      departDate: String(f.get("departDate") ?? ""),
      returnDate: roundTrip ? String(f.get("returnDate") ?? "") || undefined : undefined,
      adt: Number(f.get("adt") ?? 1),
      chd: Number(f.get("chd") ?? 0),
      inf: Number(f.get("inf") ?? 0),
    };
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/flights/search", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Có lỗi xảy ra");
      else setResult(data);
    } catch {
      setError("Mất kết nối, vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }

  const input = "w-full rounded border border-black/15 px-3 py-2";
  const today = useTodayVN();

  return (
    <div className="mt-6">
      <form onSubmit={onSubmit} className="grid gap-3 rounded-lg border border-black/10 p-4">
        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-1">
            <input type="radio" checked={!roundTrip} onChange={() => setRoundTrip(false)} /> Một chiều
          </label>
          <label className="flex items-center gap-1">
            <input type="radio" checked={roundTrip} onChange={() => setRoundTrip(true)} /> Khứ hồi
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <label className="text-sm">
            Điểm đi
            <input name="from" required maxLength={3} placeholder="HAN" className={`${input} uppercase`} />
          </label>
          <label className="text-sm">
            Điểm đến
            <input name="to" required maxLength={3} placeholder="SGN" className={`${input} uppercase`} />
          </label>
          <label className="text-sm">
            Ngày đi
            <input name="departDate" type="date" required min={today || undefined} defaultValue={today} key={today} className={input} />
          </label>
          {roundTrip && (
            <label className="text-sm">
              Ngày về
              <input name="returnDate" type="date" required min={today || undefined} className={input} />
            </label>
          )}
        </div>
        <div className="grid grid-cols-3 gap-3 sm:w-1/2">
          <label className="text-sm">
            Người lớn
            <input name="adt" type="number" min={1} max={9} defaultValue={1} className={input} />
          </label>
          <label className="text-sm">
            Trẻ em
            <input name="chd" type="number" min={0} max={8} defaultValue={0} className={input} />
          </label>
          <label className="text-sm">
            Em bé
            <input name="inf" type="number" min={0} max={4} defaultValue={0} className={input} />
          </label>
        </div>
        <button disabled={loading} className="rounded bg-brand px-4 py-2 text-white disabled:opacity-60 sm:w-40">
          {loading ? "Đang tìm..." : "Tìm chuyến"}
        </button>
      </form>

      {error && <p role="alert" className="mt-4 rounded bg-red-50 p-3 text-red-700">{error}</p>}

      {result && (
        <section className="mt-6" aria-live="polite">
          {result.mode === "mock" && (
            <p className="mb-3 rounded bg-amber-50 p-2 text-sm text-amber-800">
              Đang hiển thị dữ liệu mẫu (chưa nối Tripota thật).
            </p>
          )}
          {result.errors.map((e) => (
            <p key={e.system} className="mb-2 text-sm text-muted">
              Hệ {e.system}: {e.message}
            </p>
          ))}
          <p className="mb-3 text-sm text-muted">{result.offers.length} lựa chọn, sắp theo giá.</p>
          <ul className="grid gap-3">
            {result.offers.map((o) => (
              <li key={o.id} className="rounded-lg border border-black/10 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="grid gap-2">
                    {o.journeys.map((j) => (
                      <div key={j.leg} className="text-sm">
                        <span className="font-medium">
                          {j.leg === 2 ? "Về" : "Đi"} {dayLabel(j.departAt)}: {time(j.departAt)} {j.from} → {time(j.arriveAt)} {j.to}
                        </span>
                        <span className="ml-2 text-muted">
                          {j.flightNumbers.join(", ")} · {duration(j.durationMin)} ·{" "}
                          {j.stops === 0 ? "bay thẳng" : `${j.stops} điểm dừng`}
                        </span>
                        <div className="text-muted">
                          Hạng {j.fareClass ?? "?"} · xách tay {j.handBaggage ?? "?"} · ký gửi{" "}
                          {j.freeBaggage ?? "không có"}
                          {j.noRefund && " · không hoàn"} · còn {j.minSeatAvl} chỗ
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-semibold text-brand">{vnd.format(o.priceAdt)}</div>
                    <div className="text-xs text-muted">/ người lớn · tổng {vnd.format(o.totalPrice)}</div>
                    <Link
                      href={`/ve-may-bay/dat-cho?o=${encodeURIComponent(o.id)}`}
                      className="mt-2 inline-block rounded bg-brand px-4 py-1.5 text-sm text-white"
                    >
                      Chọn
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
