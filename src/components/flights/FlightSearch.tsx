"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AirportInput } from "./AirportInput";
import { airportLabel } from "@/lib/flights/airports";
import { fromSearchParams, pushRecent, RECENT_KEY, searchKey, toQueryString, validRecent, type SearchQuery } from "@/lib/flights/query";
import {
  carrierFacets,
  EMPTY_FILTER,
  filterOffers,
  SORT_LABEL,
  sortOffers,
  TIME_SLOTS,
  type ResultFilter,
  type SortKey,
} from "@/lib/flights/results";
import type { FlightOffer, SearchInput } from "@/lib/tripota/types";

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

type Form = { from: string; to: string; departDate: string; returnDate: string; adt: number; chd: number; inf: number };

const EMPTY_FORM: Form = { from: "", to: "", departDate: "", returnDate: "", adt: 1, chd: 0, inf: 0 };

function readRecent(): string {
  try {
    return localStorage.getItem(RECENT_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}
const recentListeners = new Set<() => void>();
function subscribeRecent(cb: () => void) {
  recentListeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    recentListeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
function saveRecent(q: SearchInput) {
  try {
    const list = JSON.parse(readRecent());
    localStorage.setItem(RECENT_KEY, JSON.stringify(pushRecent(Array.isArray(list) ? list : [], q)));
    recentListeners.forEach((cb) => cb());
  } catch {
    // Trình duyệt chặn localStorage: bỏ qua.
  }
}

export function FlightSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const urlQuery = useMemo(() => fromSearchParams(new URLSearchParams(params.toString())), [params]);

  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [roundTrip, setRoundTrip] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [filter, setFilter] = useState<ResultFilter>(EMPTY_FILTER);
  const [sort, setSortState] = useState<SortKey>("price");
  const lastKey = useRef<string | null>(null);
  const facets = useMemo(() => carrierFacets(result?.offers ?? []), [result]);
  const shown = useMemo(() => sortOffers(filterOffers(result?.offers ?? [], filter), sort), [result, filter, sort]);
  const toggle = (key: "carriers" | "slots", value: string) =>
    setFilter((f) => ({ ...f, [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value] }));
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const today = useTodayVN();
  const recentRaw = useSyncExternalStore(subscribeRecent, readRecent, () => "[]");
  const recent = useMemo(() => {
    try {
      return validRecent(JSON.parse(recentRaw), today);
    } catch {
      return [];
    }
  }, [recentRaw, today]);

  const runSearch = useCallback(async (q: SearchInput) => {
    setLoading(true);
    setError(null);
    setResult(null);
    setFilter(EMPTY_FILTER);
    try {
      const res = await fetch("/api/flights/search", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(q),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Có lỗi xảy ra");
      else {
        setResult(data);
        saveRecent(q);
      }
    } catch {
      setError("Mất kết nối, vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }, []);

  // URL là nguồn sự thật: mở link chia sẻ, bấm quay lại/tiến tới đều điền form theo URL...
  const urlKey = urlQuery ? toQueryString(urlQuery) : null;
  const [syncedUrl, setSyncedUrl] = useState<string | null>(null);
  if (urlQuery && urlKey !== syncedUrl) {
    setSyncedUrl(urlKey);
    setSortState(urlQuery.sort ?? "price");
    setForm({
      from: urlQuery.from,
      to: urlQuery.to,
      departDate: urlQuery.departDate,
      returnDate: urlQuery.returnDate ?? "",
      adt: urlQuery.adt,
      chd: urlQuery.chd,
      inf: urlQuery.inf,
    });
    setRoundTrip(!!urlQuery.returnDate);
  }

  // ...và tìm lại khi tuyến/ngày/số khách trên URL đổi (đổi cách sắp xếp thì không).
  useEffect(() => {
    if (!urlQuery) return;
    const key = searchKey(urlQuery);
    if (key === lastKey.current) return;
    lastKey.current = key;
    void runSearch(urlQuery);
  }, [urlQuery, runSearch]);

  function go(q: SearchQuery, replace = false) {
    const url = `${pathname}?${toQueryString(q)}`;
    if (replace) router.replace(url, { scroll: false });
    else router.push(url, { scroll: false });
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!form.from || !form.to) return setError("Chọn điểm đi và điểm đến.");
    if (form.from === form.to) return setError("Điểm đi và điểm đến phải khác nhau.");
    const q: SearchInput = {
      from: form.from,
      to: form.to,
      departDate: form.departDate || today,
      returnDate: roundTrip ? form.returnDate || undefined : undefined,
      adt: form.adt,
      chd: form.chd,
      inf: form.inf,
    };
    // Bấm tìm lại đúng điều kiện cũ: URL không đổi nên tìm trực tiếp.
    if (urlQuery && searchKey(urlQuery) === searchKey(q)) void runSearch(q);
    else go({ ...q, sort });
  }

  function setSort(k: SortKey) {
    setSortState(k);
    if (urlQuery) go({ ...urlQuery, sort: k }, true);
  }

  const input = "w-full rounded border border-black/15 px-3 py-2";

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
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr_1fr_1fr] sm:items-end">
          <AirportInput name="from" label="Điểm đi" value={form.from} onChange={(c) => set("from", c)} placeholder="Hà Nội, HAN..." />
          <button
            type="button"
            aria-label="Đổi chiều điểm đi và điểm đến"
            title="Đổi chiều"
            onClick={() => setForm((f) => ({ ...f, from: f.to, to: f.from }))}
            className="-my-3 h-9 w-9 justify-self-end rounded-full border border-black/15 bg-white hover:bg-black/5 sm:my-0 sm:h-10 sm:w-10 sm:justify-self-center"
          >
            ⇄
          </button>
          <AirportInput name="to" label="Điểm đến" value={form.to} onChange={(c) => set("to", c)} placeholder="TP. Hồ Chí Minh, SGN..." />
          <label className="text-sm">
            Ngày đi
            <input
              name="departDate"
              type="date"
              required
              min={today || undefined}
              value={form.departDate || today}
              onChange={(e) => set("departDate", e.target.value)}
              className={input}
            />
          </label>
          {roundTrip ? (
            <label className="text-sm">
              Ngày về
              <input
                name="returnDate"
                type="date"
                required
                min={form.departDate || today || undefined}
                value={form.returnDate}
                onChange={(e) => set("returnDate", e.target.value)}
                className={input}
              />
            </label>
          ) : (
            <span className="hidden sm:block" />
          )}
        </div>
        <div className="grid grid-cols-3 gap-3 sm:w-1/2">
          <label className="text-sm">
            Người lớn
            <input name="adt" type="number" min={1} max={9} value={form.adt} onChange={(e) => set("adt", Number(e.target.value) || 1)} className={input} />
          </label>
          <label className="text-sm">
            <span title="Từ 2 đến dưới 12 tuổi">Trẻ em <span className="text-xs text-muted">2–11</span></span>
            <input name="chd" type="number" min={0} max={8} value={form.chd} onChange={(e) => set("chd", Number(e.target.value) || 0)} className={input} />
          </label>
          <label className="text-sm">
            <span title="Dưới 2 tuổi">Em bé <span className="text-xs text-muted">&lt;2</span></span>
            <input name="inf" type="number" min={0} max={4} value={form.inf} onChange={(e) => set("inf", Number(e.target.value) || 0)} className={input} />
          </label>
        </div>
        <button disabled={loading} className="rounded bg-brand px-4 py-2 text-white disabled:opacity-60 sm:w-40">
          {loading ? "Đang tìm..." : "Tìm chuyến"}
        </button>
        {recent.length > 0 && !result && !loading && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Tìm gần đây:</span>
            {recent.map((q) => (
              <button
                key={searchKey(q)}
                type="button"
                onClick={() => go(q)}
                className="rounded-full border border-black/15 px-3 py-1 hover:border-brand"
              >
                {q.from} → {q.to} · {dayLabel(q.departDate).slice(0, 5)}
                {q.returnDate && ` – ${dayLabel(q.returnDate).slice(0, 5)}`}
              </button>
            ))}
          </div>
        )}
      </form>

      {error && <p role="alert" className="mt-4 rounded bg-red-50 p-3 text-red-700">{error}</p>}

      {result && (
        <section className="mt-6" aria-live="polite">
          {urlQuery && (
            <h2 className="mb-2 font-semibold">
              {airportLabel(urlQuery.from)} → {airportLabel(urlQuery.to)}
              <span className="ml-2 text-sm font-normal text-muted">
                {dayLabel(urlQuery.departDate)}
                {urlQuery.returnDate && ` – ${dayLabel(urlQuery.returnDate)}`} · {urlQuery.adt + urlQuery.chd + urlQuery.inf} khách
              </span>
            </h2>
          )}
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
          {result.offers.length > 0 && (
            <div className="mb-4 grid gap-2 rounded-lg border border-black/10 p-3 text-sm" aria-label="Lọc và sắp xếp">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <label className="flex items-center gap-1">
                  Sắp xếp
                  <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="rounded border border-black/15 px-2 py-1">
                    {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
                      <option key={k} value={k}>
                        {SORT_LABEL[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={filter.nonstop} onChange={(e) => setFilter((f) => ({ ...f, nonstop: e.target.checked }))} />
                  Chỉ bay thẳng
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="text-muted">Hãng:</span>
                {facets.map((c) => (
                  <label key={c.code} className="flex items-center gap-1">
                    <input type="checkbox" checked={filter.carriers.includes(c.code)} onChange={() => toggle("carriers", c.code)} />
                    {c.code} <span className="text-muted">từ {vnd.format(c.minPrice)}</span>
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="text-muted">Giờ đi:</span>
                {TIME_SLOTS.map((t) => (
                  <label key={t.id} className="flex items-center gap-1">
                    <input type="checkbox" checked={filter.slots.includes(t.id)} onChange={() => toggle("slots", t.id)} />
                    {t.label}
                  </label>
                ))}
              </div>
            </div>
          )}
          <p className="mb-3 text-sm text-muted">
            {shown.length === result.offers.length
              ? `${result.offers.length} lựa chọn.`
              : `${shown.length}/${result.offers.length} lựa chọn khớp bộ lọc.`}{" "}
            {shown.length === 0 && result.offers.length > 0 && (
              <button type="button" onClick={() => setFilter(EMPTY_FILTER)} className="underline">
                Bỏ lọc
              </button>
            )}
          </p>
          <ul className="grid gap-3">
            {shown.map((o) => (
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
