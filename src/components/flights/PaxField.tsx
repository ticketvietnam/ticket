"use client";

import { useState } from "react";
import { Sheet } from "./Sheet";
import { paxBounds, paxLabel, stepPax, type Pax } from "@/lib/flights/pax";

const ROWS: { key: keyof Pax; label: string; hint: string }[] = [
  { key: "adt", label: "Người lớn", hint: "Từ 12 tuổi" },
  { key: "chd", label: "Trẻ em", hint: "Từ 2 đến 11 tuổi" },
  { key: "inf", label: "Em bé", hint: "Dưới 2 tuổi, ngồi cùng người lớn" },
];

/** Ô hành khách: một ô gộp, bấm mở bảng chọn số khách bằng nút + và −. */
export function PaxField({ value, onChange }: { value: Pax; onChange: (p: Pax) => void }) {
  const [open, setOpen] = useState(false);
  const bounds = paxBounds(value);
  return (
    <div className="relative">
      <input type="hidden" name="adt" value={value.adt} />
      <input type="hidden" name="chd" value={value.chd} />
      <input type="hidden" name="inf" value={value.inf} />
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="flex h-full w-full flex-col items-start rounded-xl border border-black/15 bg-white px-3 py-2 text-left hover:border-brand focus-visible:outline-2 focus-visible:outline-brand"
      >
        <span className="text-xs text-muted">Hành khách</span>
        <span className="truncate font-semibold">{paxLabel(value)}</span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Hành khách" align="right">
        <ul className="divide-y divide-black/5">
          {ROWS.map((r, i) => (
            <li key={r.key} className="flex items-center justify-between gap-3 py-2">
              <span>
                <span className="block">{r.label}</span>
                <span className="block text-xs text-muted">{r.hint}</span>
              </span>
              <span className="flex items-center gap-1" role="group" aria-label={r.label}>
                <Step
                  label={`Bớt ${r.label.toLowerCase()}`}
                  disabled={value[r.key] <= bounds[r.key].min}
                  onClick={() => onChange(stepPax(value, r.key, -1))}
                >
                  −
                </Step>
                <output className="w-8 text-center font-semibold tabular-nums" aria-live="polite">
                  {value[r.key]}
                </output>
                <Step
                  label={`Thêm ${r.label.toLowerCase()}`}
                  disabled={value[r.key] >= bounds[r.key].max}
                  onClick={() => onChange(stepPax(value, r.key, 1))}
                  autoFocus={i === 0}
                >
                  +
                </Step>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">Tối đa 9 khách có ghế mỗi lượt đặt. Mỗi em bé đi cùng một người lớn.</p>
        <button type="button" onClick={() => setOpen(false)} className="mt-3 w-full rounded-xl bg-brand py-3 font-semibold text-white sm:hidden">
          Xong
        </button>
      </Sheet>
    </div>
  );
}

function Step({
  label,
  disabled,
  onClick,
  children,
  autoFocus,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
  autoFocus?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      data-autofocus={autoFocus ? "" : undefined}
      className="grid h-11 w-11 place-items-center rounded-full border border-brand text-lg text-brand hover:bg-brand/10 disabled:border-black/15 disabled:text-black/25"
    >
      {children}
    </button>
  );
}
