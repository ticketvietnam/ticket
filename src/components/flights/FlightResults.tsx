"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Sheet } from "./Sheet";
import { airportLabel } from "@/lib/flights/airports";
import { airlineName } from "@/lib/flights/airlines";
import { shortDate } from "@/lib/flights/dates";
import type { SearchQuery } from "@/lib/flights/query";
import {
  arrivalDayOffset,
  carrierFacets,
  dateStrip,
  durationLabel,
  EMPTY_FILTER,
  filterOffers,
  shiftDepart,
  SORT_LABEL,
  sortOffers,
  TIME_SLOTS,
  type ResultFilter,
  type SortKey,
} from "@/lib/flights/results";
import type { FlightOffer } from "@/lib/tripota/types";

export type Result = { mode: "live" | "mock"; offers: FlightOffer[]; errors: { system: string; message: string }[] };

const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 });

const SORT_SHORT: Record<SortKey, string> = { price: "Rẻ nhất", depart: "Sớm nhất", duration: "Nhanh nhất" };

/** Màu nhận biết hãng trên thẻ (chỉ là ô màu có mã hãng, không phải logo). */
const CARRIER_COLOR: Record<string, string> = { VN: "#0b5c73", VJ: "#d71920", QH: "#1b6e3a", VU: "#8a1538", BL: "#0a4ea2" };

/**
 * Phần kết quả: dải ngày, sắp xếp và lọc, danh sách thẻ chuyến.
 * Trạng thái lọc nằm ở FlightSearch để giữ nguyên khi đổi cách sắp xếp.
 */
export function FlightResults({
  query,
  today,
  loading,
  result,
  sort,
  onSort,
  filter,
  onFilter,
  onGo,
}: {
  query: SearchQuery;
  today: string;
  loading: boolean;
  result: Result | null;
  sort: SortKey;
  onSort: (k: SortKey) => void;
  filter: ResultFilter;
  onFilter: (f: ResultFilter) => void;
  onGo: (q: SearchQuery) => void;
}) {
  const [filterOpen, setFilterOpen] = useState(false);
  const offers = useMemo(() => result?.offers ?? [], [result]);
  const facets = useMemo(() => carrierFacets(offers), [offers]);
  const shown = useMemo(() => sortOffers(filterOffers(offers, filter), sort), [offers, filter, sort]);
  const active = filter.carriers.length + filter.slots.length;
  const pax = query.adt + query.chd + query.inf;

  return (
    <section className="mt-4" aria-live="polite" aria-busy={loading}>
      <h2 className="sr-only">
        {airportLabel(query.from)} → {airportLabel(query.to)}
        <span>
          {" "}
          {shortDate(query.departDate)}
          {query.returnDate && ` – ${shortDate(query.returnDate)}`} · {pax} khách
        </span>
      </h2>

      <DateStrip query={query} today={today} onGo={onGo} />

      {result?.mode === "mock" && (
        <p className="mt-3 rounded-lg bg-amber-50 p-2 text-sm text-amber-800">Đang hiển thị dữ liệu mẫu (chưa nối Tripota thật).</p>
      )}
      {result?.errors.map((e) => (
        <p key={e.system} className="mt-2 text-sm text-muted">
          Hệ {e.system}: {e.message}
        </p>
      ))}

      <div className="mt-3 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <aside className="hidden rounded-xl border border-black/10 bg-white p-4 lg:sticky lg:top-36 lg:block" aria-label="Bộ lọc">
          <Filters facets={facets} filter={filter} onFilter={onFilter} />
        </aside>

        <div>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 text-sm sm:mx-0 sm:px-0">
            <span role="radiogroup" aria-label="Sắp xếp" className="contents">
            {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
              <label key={k} className={chip(sort === k)} title={SORT_LABEL[k]}>
                <input type="radio" name="sort" className="sr-only" checked={sort === k} onChange={() => onSort(k)} aria-label={SORT_LABEL[k]} />
                {SORT_SHORT[k]}
              </label>
            ))}
            </span>
            <label className={chip(filter.nonstop)}>
              <input
                type="checkbox"
                className="sr-only"
                checked={filter.nonstop}
                onChange={(e) => onFilter({ ...filter, nonstop: e.target.checked })}
                aria-label="Chỉ bay thẳng"
              />
              Bay thẳng
            </label>
            <span className="relative lg:hidden">
              <button type="button" className={chip(active > 0)} onClick={() => setFilterOpen(true)} aria-haspopup="dialog">
                Lọc{active > 0 && ` (${active})`} ▾
              </button>
              <Sheet open={filterOpen} onClose={() => setFilterOpen(false)} title="Lọc chuyến bay" align="right">
                <Filters facets={facets} filter={filter} onFilter={onFilter} />
                <button
                  type="button"
                  onClick={() => setFilterOpen(false)}
                  className="mt-4 w-full rounded-xl bg-brand py-3 font-semibold text-white sm:hidden"
                >
                  Xem {shown.length} chuyến
                </button>
              </Sheet>
            </span>
          </div>

          {loading && <Skeleton />}

          {!loading && result && (
            <>
              <p className="mt-2 mb-2 text-sm text-muted">
                {shown.length === offers.length ? `${offers.length} lựa chọn.` : `${shown.length}/${offers.length} lựa chọn khớp bộ lọc.`}{" "}
                {(active > 0 || filter.nonstop) && (
                  <button type="button" onClick={() => onFilter(EMPTY_FILTER)} className="text-brand underline">
                    Bỏ lọc
                  </button>
                )}
              </p>
              {offers.length === 0 && (
                <div className="rounded-xl border border-dashed border-black/15 p-6 text-center">
                  <p className="font-semibold">Không còn chuyến cho ngày này</p>
                  <p className="mt-1 text-sm text-muted">Thử chọn ngày khác ở dải ngày phía trên, hoặc đổi điểm đi, điểm đến.</p>
                </div>
              )}
              <ul className="grid gap-3">
                {shown.map((o) => (
                  <OfferCard key={o.id} offer={o} pax={pax} />
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function chip(on: boolean) {
  return `inline-flex h-10 shrink-0 cursor-pointer items-center rounded-full border px-4 whitespace-nowrap has-focus-visible:outline-2 has-focus-visible:outline-brand ${
    on ? "border-brand bg-brand/10 font-semibold text-brand" : "border-black/15 bg-white hover:border-brand"
  }`;
}

function DateStrip({ query, today, onGo }: { query: SearchQuery; today: string; onGo: (q: SearchQuery) => void }) {
  if (!today) return null;
  const days = dateStrip(query.departDate, today);
  return (
    <nav aria-label="Đổi ngày đi" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1.5 sm:grid sm:min-w-0 sm:grid-cols-7">
        {days.map((d) => {
          const on = d === query.departDate;
          return (
            <li key={d}>
              <button
                type="button"
                aria-current={on ? "date" : undefined}
                onClick={() => !on && onGo(shiftDepart(query, d))}
                className={`w-full min-w-16 rounded-xl border px-2 py-2 text-center text-sm ${
                  on ? "border-brand bg-brand text-white" : "border-black/10 bg-white hover:border-brand"
                }`}
              >
                <span className="block font-semibold">{shortDate(d).split(", ")[1]}</span>
                <span className={`block text-xs ${on ? "text-white/85" : "text-muted"}`}>{shortDate(d).split(",")[0]}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Filters({
  facets,
  filter,
  onFilter,
}: {
  facets: { code: string; minPrice: number }[];
  filter: ResultFilter;
  onFilter: (f: ResultFilter) => void;
}) {
  const toggle = (key: "carriers" | "slots", v: string) =>
    onFilter({ ...filter, [key]: filter[key].includes(v) ? filter[key].filter((x) => x !== v) : [...filter[key], v] });
  return (
    <div className="grid gap-4 text-sm">
      <fieldset>
        <legend className="mb-1 font-semibold">Hãng bay</legend>
        {facets.map((c) => (
          <label key={c.code} className="flex min-h-11 cursor-pointer items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4" checked={filter.carriers.includes(c.code)} onChange={() => toggle("carriers", c.code)} />
              {airlineName(c.code)}
            </span>
            <span className="text-muted tabular-nums">{vnd.format(c.minPrice)}</span>
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend className="mb-1 font-semibold">Giờ cất cánh chiều đi</legend>
        <div className="grid grid-cols-2 gap-2">
          {TIME_SLOTS.map((t) => (
            <label key={t.id} className={`${chip(filter.slots.includes(t.id))} justify-center rounded-xl px-2`}>
              <input type="checkbox" className="sr-only" checked={filter.slots.includes(t.id)} onChange={() => toggle("slots", t.id)} />
              {t.label}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="mt-3 grid gap-3" aria-label="Đang tìm chuyến">
      <p className="text-sm text-muted">Đang tìm giá từ các hãng...</p>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-36 animate-pulse rounded-xl border border-black/5 bg-black/[0.04]" />
      ))}
    </div>
  );
}

function OfferCard({ offer: o, pax }: { offer: FlightOffer; pax: number }) {
  const minSeats = Math.min(...o.journeys.map((j) => j.minSeatAvl ?? 9));
  return (
    <li className="relative rounded-xl border border-black/10 bg-white p-4 transition hover:border-brand hover:shadow-md">
      <div className="grid gap-4">
        {o.journeys.map((j) => {
          const plus = arrivalDayOffset(j.departAt, j.arriveAt);
          const carrier = j.carriers[0] ?? "";
          return (
            <div key={j.leg}>
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-[10px] font-bold text-white"
                    style={{ background: CARRIER_COLOR[carrier] ?? "#5b6372" }}
                    aria-hidden="true"
                  >
                    {carrier}
                  </span>
                  <span className="truncate font-medium">
                    {airlineName(carrier)} · {j.flightNumbers.join(", ")}
                  </span>
                </span>
                {o.journeys.length > 1 && (
                  <span className="shrink-0 text-xs text-muted">
                    {j.leg === 2 ? "Chiều về" : "Chiều đi"} · {shortDate(j.departAt)}
                  </span>
                )}
              </div>
              <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                <div>
                  <div className="text-xl font-bold tabular-nums">{j.departAt.slice(11, 16)}</div>
                  <div className="text-xs text-muted">{j.from}</div>
                </div>
                <div className="text-center text-xs text-muted">
                  <div>{durationLabel(j.durationMin)}</div>
                  <div className="relative my-1 h-px bg-black/20">
                    <span className="absolute top-1/2 right-0 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-black/30" />
                  </div>
                  <div className={j.stops ? "text-amber-700" : ""}>{j.stops === 0 ? "Bay thẳng" : `${j.stops} điểm dừng`}</div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-bold tabular-nums">
                    {j.arriveAt.slice(11, 16)}
                    {plus > 0 && <sup className="ml-0.5 text-xs font-semibold text-amber-700">+{plus}</sup>}
                  </div>
                  <div className="text-xs text-muted">{j.to}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3 border-t border-black/5 pt-3">
        <div className="flex flex-wrap gap-1.5 text-xs">
          <Tag>Xách tay {o.journeys[0].handBaggage ?? "theo hãng"}</Tag>
          <Tag muted={!o.journeys[0].freeBaggage}>{o.journeys[0].freeBaggage ? `Ký gửi ${o.journeys[0].freeBaggage}` : "Chưa gồm ký gửi"}</Tag>
          {o.journeys.some((j) => j.noRefund) && <Tag muted>Không hoàn</Tag>}
          {minSeats <= 3 && <span className="rounded-md bg-orange-50 px-2 py-0.5 font-medium text-orange-800">Còn {minSeats} chỗ</span>}
        </div>
        <div className="ml-auto flex items-end gap-3">
          <div className="text-right">
            <div data-testid="offer-price" className="text-lg font-bold whitespace-nowrap text-accent tabular-nums">{vnd.format(pax > 1 ? o.totalPrice : o.priceAdt)}</div>
            <div className="text-xs text-muted">{pax > 1 ? `Tổng ${pax} khách · ${vnd.format(o.priceAdt)}/người lớn` : "Mỗi người lớn"}</div>
          </div>
          {/* Liên kết phủ cả thẻ: bấm chỗ nào trên thẻ cũng chọn chuyến. */}
          <Link
            href={`/ve-may-bay/dat-cho?o=${encodeURIComponent(o.id)}`}
            className="rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Chọn
          </Link>
        </div>
      </div>
    </li>
  );
}

function Tag({ children, muted = false }: { children: React.ReactNode; muted?: boolean }) {
  return <span className={`rounded-md px-2 py-0.5 ${muted ? "bg-black/5 text-muted" : "bg-emerald-50 text-emerald-800"}`}>{children}</span>;
}
