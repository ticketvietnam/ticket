"use client";

import { useId, useMemo, useState } from "react";
import { airportLabel, findAirport, isIataCode, searchAirports } from "@/lib/flights/airports";

/**
 * Ô chọn sân bay có gợi ý (combobox theo ARIA). Gõ tên thành phố không dấu, tên sân bay
 * hoặc mã IATA; giá trị gửi đi là mã 3 chữ cái trong input ẩn `name`.
 */
export function AirportInput({
  name,
  label,
  value,
  onChange,
  placeholder,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (code: string) => void;
  placeholder?: string;
}) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const shown = text ?? (value ? airportLabel(value) : "");
  const options = useMemo(() => searchAirports(text ?? ""), [text]);

  function choose(code: string) {
    onChange(code);
    setText(null);
    setOpen(false);
  }

  function commitTyped() {
    // Rời ô mà chưa chọn: gõ đúng mã 3 chữ thì nhận, không thì lấy gợi ý đầu tiên.
    if (text === null) return setOpen(false);
    const t = text.trim();
    if (!t) choose("");
    else if (isIataCode(t)) choose(t.toUpperCase());
    else if (options[0]) choose(options[0].code);
    else setOpen(false);
  }

  return (
    <div className="relative text-sm">
      <label htmlFor={`${id}-in`}>{label}</label>
      <input type="hidden" name={name} value={value} />
      <input
        id={`${id}-in`}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${id}-${options[active].code}` : undefined}
        autoComplete="off"
        required
        value={shown}
        placeholder={placeholder}
        onFocus={(e) => {
          e.currentTarget.select();
          setActive(0);
          setOpen(true);
        }}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onBlur={commitTyped}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((i) => Math.min(i + 1, options.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && open && options[active]) {
            e.preventDefault();
            choose(options[active].code);
          } else if (e.key === "Escape") {
            setText(null);
            setOpen(false);
          }
        }}
        className="w-full rounded border border-black/15 px-3 py-2"
      />
      {open && options.length > 0 && (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="absolute z-20 mt-1 max-h-72 w-full min-w-64 overflow-auto rounded border border-black/15 bg-white shadow-lg"
        >
          {options.map((a, i) => (
            <li
              key={a.code}
              id={`${id}-${a.code}`}
              role="option"
              aria-selected={i === active}
              // mousedown để chọn trước khi input mất focus.
              onMouseDown={(e) => {
                e.preventDefault();
                choose(a.code);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 ${i === active ? "bg-brand/10" : ""}`}
            >
              <span>
                <span className="font-medium">{a.city}</span>
                <span className="block text-xs text-muted">Sân bay {a.name}{a.country !== "VN" ? "" : ", Việt Nam"}</span>
              </span>
              <span className="font-mono text-xs text-muted">{a.code}</span>
            </li>
          ))}
        </ul>
      )}
      {value && !findAirport(value) && <span className="mt-0.5 block text-xs text-muted">Mã sân bay {value}</span>}
    </div>
  );
}
