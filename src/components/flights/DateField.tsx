"use client";

import { useState } from "react";
import { Sheet } from "./Sheet";
import { addDays, addMonths, longDate, monthGrid, monthOf, pickDate, shortDate, WEEK_HEADER } from "@/lib/flights/dates";

type Editing = "depart" | "return";

/**
 * Ô ngày đi (và ngày về khi khứ hồi) mở một lịch chung: chọn ngày đi rồi ngày về trên
 * cùng lịch. Giá trị gửi đi nằm trong input ẩn `departDate`, `returnDate`.
 */
export function DateField({
  depart,
  ret,
  roundTrip,
  min,
  onChange,
}: {
  depart: string;
  ret: string;
  roundTrip: boolean;
  /** Ngày sớm nhất được chọn (hôm nay, giờ Việt Nam). Rỗng khi chưa biết (lúc dựng tĩnh). */
  min: string;
  onChange: (v: { depart: string; ret: string }) => void;
}) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [view, setView] = useState<[number, number] | null>(null);
  const max = min ? addDays(min, 365) : "";

  function openAt(which: Editing) {
    const anchor = (which === "return" && (ret || depart)) || depart || min;
    setView(anchor ? monthOf(anchor) : null);
    setEditing(which);
  }

  function choose(day: string) {
    if (!editing) return;
    const r = pickDate({ depart, ret, roundTrip, editing }, day);
    onChange({ depart: r.depart, ret: r.ret });
    setEditing(r.next);
  }

  const [vy, vm] = view ?? (min ? monthOf(min) : [2026, 1]);
  const months = [[vy, vm], addMonths(vy, vm, 1)] as [number, number][];
  const idx = (y: number, m: number) => y * 12 + m;
  const canPrev = !!min && idx(vy, vm) > idx(...monthOf(min));
  const canNext = !!max && idx(...addMonths(vy, vm, 1)) < idx(...monthOf(max));

  const field =
    "flex h-full w-full flex-col items-start rounded-xl border border-black/15 bg-white px-3 py-2 text-left hover:border-brand focus-visible:outline-2 focus-visible:outline-brand";

  return (
    <div className="relative">
      <input type="hidden" name="departDate" value={depart} />
      {roundTrip && <input type="hidden" name="returnDate" value={ret} />}
      <div className={`grid gap-2 ${roundTrip ? "grid-cols-2" : "grid-cols-1"}`}>
        <button type="button" className={field} onClick={() => openAt("depart")} aria-haspopup="dialog">
          <span className="text-xs text-muted">Ngày đi</span>
          <span className="font-semibold" aria-label={depart ? longDate(depart) : undefined}>
            {depart ? shortDate(depart) : "Chọn ngày"}
          </span>
        </button>
        {roundTrip && (
          <button type="button" className={field} onClick={() => openAt("return")} aria-haspopup="dialog">
            <span className="text-xs text-muted">Ngày về</span>
            <span className={ret ? "font-semibold" : "font-semibold text-muted"} aria-label={ret ? longDate(ret) : undefined}>
              {ret ? shortDate(ret) : "Chọn ngày"}
            </span>
          </button>
        )}
      </div>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === "return" ? "Chọn ngày về" : "Chọn ngày đi"} wide>
        {roundTrip && (
          <p className="mb-3 text-sm text-muted">
            Đi <b className="text-foreground">{depart ? shortDate(depart) : "..."}</b> · Về{" "}
            <b className="text-foreground">{ret ? shortDate(ret) : "..."}</b>
          </p>
        )}
        <div className="relative z-10 -mb-11 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setView(addMonths(vy, vm, -1))}
            disabled={!canPrev}
            aria-label="Tháng trước"
            className="h-11 w-11 rounded-full text-lg hover:bg-black/5 disabled:opacity-30"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => setView(addMonths(vy, vm, 1))}
            disabled={!canNext}
            aria-label="Tháng sau"
            className="h-11 w-11 rounded-full text-lg hover:bg-black/5 disabled:opacity-30"
          >
            ›
          </button>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          {months.map(([y, m]) => (
            <Month key={`${y}-${m}`} y={y} m={m} min={min} max={max} depart={depart} ret={roundTrip ? ret : ""} onPick={choose} />
          ))}
        </div>
      </Sheet>
    </div>
  );
}

function Month({
  y,
  m,
  min,
  max,
  depart,
  ret,
  onPick,
}: {
  y: number;
  m: number;
  min: string;
  max: string;
  depart: string;
  ret: string;
  onPick: (day: string) => void;
}) {
  return (
    <div>
      <h3 className="mb-2 flex h-11 items-center justify-center font-semibold">
        Tháng {m}/{y}
      </h3>
      <table className="w-full table-fixed border-collapse text-center text-sm">
        <thead>
          <tr>
            {WEEK_HEADER.map((d) => (
              <th key={d} scope="col" className={`pb-1 text-xs font-normal ${d === "CN" ? "text-red-600" : "text-muted"}`}>
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(y, m).map((week, i) => (
            <tr key={i}>
              {week.map((day, j) => {
                if (!day) return <td key={j} />;
                const off = (!!min && day < min) || (!!max && day > max);
                const edge = day === depart || day === ret;
                const inRange = !!depart && !!ret && day > depart && day < ret;
                return (
                  <td key={j} className={`p-0 ${inRange ? "bg-brand/10" : ""}`}>
                    <button
                      type="button"
                      disabled={off}
                      aria-pressed={edge}
                      aria-label={longDate(day)}
                      onClick={() => onPick(day)}
                      className={`h-11 w-full rounded-lg text-sm tabular-nums disabled:text-black/25 ${
                        edge ? "bg-brand font-semibold text-white" : "hover:bg-brand/10"
                      } ${j === 6 && !edge && !off ? "text-red-600" : ""}`}
                    >
                      {Number(day.slice(8))}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
