"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AirportInput } from "./AirportInput";
import { DateField } from "./DateField";
import { PaxField } from "./PaxField";
import { airportLabel, findAirport } from "@/lib/flights/airports";
import { shortDate } from "@/lib/flights/dates";
import { paxShort } from "@/lib/flights/pax";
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

function cityName(code: string): string {
  return findAirport(code)?.city ?? code;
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
  // Đang có kết quả trên URL: form thu thành thanh tóm tắt, bấm "Sửa" mới mở lại.
  const [editing, setEditing] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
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
    if (roundTrip && !q.returnDate) return setError("Chọn ngày về.");
    setEditing(false);
    rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    // Bấm tìm lại đúng điều kiện cũ: URL không đổi nên tìm trực tiếp.
    if (urlQuery && searchKey(urlQuery) === searchKey(q)) void runSearch(q);
    else go({ ...q, sort });
  }

  function setSort(k: SortKey) {
    setSortState(k);
    if (urlQuery) go({ ...urlQuery, sort: k }, true);
  }

  const collapsed = !!urlQuery && !editing;
  const segment = (on: boolean) =>
    `flex-1 cursor-pointer rounded-lg px-3 py-1.5 text-center has-focus-visible:outline-2 has-focus-visible:outline-brand ${
      on ? "bg-white font-semibold shadow-sm" : "text-muted"
    }`;

  return (
    <div ref={rootRef} className="scroll-mt-16">
      {collapsed && urlQuery && (
        <div className="sticky top-14 z-20 -mx-4 flex items-center justify-between gap-3 bg-brand px-4 py-2.5 text-white shadow sm:mx-0 sm:rounded-xl">
          <div className="min-w-0">
            <div className="truncate font-semibold">
              {cityName(urlQuery.from)} → {cityName(urlQuery.to)}
            </div>
            <div className="truncate text-sm text-white/85">
              {shortDate(urlQuery.departDate)}
              {urlQuery.returnDate && ` – ${shortDate(urlQuery.returnDate)}`} · {paxShort(urlQuery)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="shrink-0 rounded-lg border border-white/60 px-4 py-2 text-sm font-medium hover:bg-white/10"
          >
            Sửa
          </button>
        </div>
      )}
      <form
        onSubmit={onSubmit}
        hidden={collapsed}
        className="grid gap-3 rounded-2xl bg-white p-3 shadow-lg ring-1 ring-black/5 sm:p-4"
        aria-label="Tìm chuyến bay"
      >
        <div className="flex gap-1 rounded-xl bg-black/5 p-1 text-sm sm:w-64" role="radiogroup" aria-label="Loại vé">
          <label className={segment(!roundTrip)}>
            <input type="radio" name="trip" className="sr-only" checked={!roundTrip} onChange={() => setRoundTrip(false)} />
            Một chiều
          </label>
          <label className={segment(roundTrip)}>
            <input type="radio" name="trip" className="sr-only" checked={roundTrip} onChange={() => setRoundTrip(true)} />
            Khứ hồi
          </label>
        </div>
        <div className="grid gap-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_minmax(0,1fr)_auto]">
          <div className="relative grid rounded-xl border border-black/15 sm:grid-cols-2">
            <div className="pr-14 sm:pr-6">
              <AirportInput compact name="from" label="Điểm đi" value={form.from} onChange={(c) => set("from", c)} placeholder="Thành phố hoặc mã" />
            </div>
            <div className="border-t border-black/10 pr-14 sm:border-t-0 sm:border-l sm:pr-0 sm:pl-6">
              <AirportInput compact name="to" label="Điểm đến" value={form.to} onChange={(c) => set("to", c)} placeholder="Thành phố hoặc mã" />
            </div>
            <button
              type="button"
              aria-label="Đổi chiều điểm đi và điểm đến"
              title="Đổi chiều"
              onClick={() => setForm((f) => ({ ...f, from: f.to, to: f.from }))}
              className="absolute top-1/2 right-3 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-black/15 bg-white text-brand hover:bg-brand/5 sm:right-auto sm:left-1/2 sm:-translate-x-1/2"
            >
              <span aria-hidden="true" className="sm:rotate-90">⇅</span>
            </button>
          </div>
          <DateField
            depart={form.departDate || today}
            ret={form.returnDate}
            roundTrip={roundTrip}
            min={today}
            onChange={(d) => setForm((f) => ({ ...f, departDate: d.depart, returnDate: d.ret }))}
          />
          <PaxField value={{ adt: form.adt, chd: form.chd, inf: form.inf }} onChange={(p) => setForm((f) => ({ ...f, ...p }))} />
          <button
            disabled={loading}
            className="rounded-xl bg-accent px-6 py-3 text-base font-bold text-white hover:bg-accent/90 disabled:opacity-60"
          >
            {loading ? "Đang tìm..." : "Tìm chuyến bay"}
          </button>
        </div>
        {recent.length > 0 && !result && !loading && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Tìm gần đây:</span>
            {recent.map((q) => (
              <button
                key={searchKey(q)}
                type="button"
                onClick={() => {
                  setEditing(false);
                  go(q);
                }}
                className="rounded-full border border-black/15 px-3 py-1.5 hover:border-brand"
              >
                {q.from} → {q.to} · {dayLabel(q.departDate).slice(0, 5)}
                {q.returnDate && ` – ${dayLabel(q.returnDate).slice(0, 5)}`}
              </button>
            ))}
          </div>
        )}
        {editing && urlQuery && (
          <button type="button" onClick={() => setEditing(false)} className="justify-self-start text-sm text-muted underline">
            Đóng, giữ kết quả hiện tại
          </button>
        )}
      </form>

      {error && <p role="alert" className="mt-4 rounded bg-red-50 p-3 text-red-700">{error}</p>}

      {result && (
        <section className="mt-6" aria-live="polite">
          {urlQuery && (
            <h2 className="sr-only">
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
