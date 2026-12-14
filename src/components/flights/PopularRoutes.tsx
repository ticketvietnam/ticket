"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { airportLabel } from "@/lib/flights/airports";

const ROUTES: [string, string][] = [
  ["HAN", "SGN"],
  ["SGN", "HAN"],
  ["HAN", "DAD"],
  ["SGN", "DAD"],
  ["HAN", "PQC"],
  ["SGN", "PQC"],
  ["HAN", "CXR"],
  ["SGN", "HPH"],
];

const noSubscribe = () => () => {};
/** Ngày khởi hành gợi ý: 7 ngày tới (giờ Việt Nam), tính trên trình duyệt. */
const inAWeek = () => new Date(Date.now() + 7 * 3_600_000 + 7 * 86_400_000).toISOString().slice(0, 10);

export function PopularRoutes() {
  const date = useSyncExternalStore(noSubscribe, inAWeek, () => "");
  return (
    <section className="mt-10">
      <h2 className="font-semibold">Tuyến bay phổ biến</h2>
      <ul className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        {ROUTES.map(([from, to]) => (
          <li key={from + to}>
            <Link
              href={date ? `/ve-may-bay?tu=${from}&den=${to}&di=${date}&nl=1` : "/ve-may-bay"}
              className="block rounded-lg border border-black/10 px-3 py-2 hover:border-brand"
            >
              <span className="block">{airportLabel(from).replace(/ \(.*/, "")}</span>
              <span className="block text-muted">→ {airportLabel(to).replace(/ \(.*/, "")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
