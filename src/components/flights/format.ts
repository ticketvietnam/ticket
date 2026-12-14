import type { FlightOffer } from "@/lib/tripota/types";

export const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 });

export function hhmm(iso: string): string {
  return iso.slice(11, 16);
}

export function dmy(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

export function journeyLine(j: FlightOffer["journeys"][number]): string {
  return `${j.leg === 2 ? "Về" : "Đi"} ${dmy(j.departAt)}: ${hhmm(j.departAt)} ${j.from} → ${hhmm(j.arriveAt)} ${j.to} · ${j.flightNumbers.join(", ")}`;
}
