"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { fareConditions } from "@/lib/flights/results";
import type { FlightOffer } from "@/lib/tripota/types";
import { journeyLine, vnd } from "./format";

type Checked = {
  offer: FlightOffer;
  total: number;
  priceChanged: boolean;
  isDomestic: boolean;
  pax: { adt: number; chd: number; inf: number };
  departDate: string;
  holdOpen: boolean;
};

type PaxType = "ADT" | "CHD" | "INF";
const PAX_LABEL: Record<PaxType, string> = { ADT: "Người lớn", CHD: "Trẻ em (2–11 tuổi)", INF: "Em bé (dưới 2 tuổi)" };

export function BookingForm() {
  const offerId = useSearchParams().get("o") ?? "";
  const router = useRouter();
  const [checked, setChecked] = useState<Checked | null>(null);
  const [error, setError] = useState<string | null>(offerId ? null : "Chưa chọn chuyến bay.");
  const [submitting, setSubmitting] = useState(false);
  /** Giá mới hãng báo khi giữ chỗ; khách phải tích đồng ý lại. */
  const [repriced, setRepriced] = useState(false);

  useEffect(() => {
    if (!offerId) return;
    let cancelled = false;
    fetch("/api/flights/select", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ offerId }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) setError(data.error ?? "Không kiểm tra được giá.");
        else setChecked(data);
      })
      .catch(() => !cancelled && setError("Mất kết nối, vui lòng thử lại."));
    return () => {
      cancelled = true;
    };
  }, [offerId]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!checked) return;
    const f = new FormData(e.currentTarget);
    const types: PaxType[] = [
      ...Array<PaxType>(checked.pax.adt).fill("ADT"),
      ...Array<PaxType>(checked.pax.chd).fill("CHD"),
      ...Array<PaxType>(checked.pax.inf).fill("INF"),
    ];
    const passengers = types.map((type, i) => {
      const get = (k: string) => String(f.get(`p${i}.${k}`) ?? "").trim();
      const dob = get("dob");
      const passportNo = get("passport");
      return {
        type,
        gender: get("gender"),
        surname: get("surname"),
        givenName: get("givenName"),
        ...(dob ? { dateOfBirth: dob } : {}),
        ...(passportNo
          ? { passport: { number: passportNo, national: get("national") || "VNM", expiryDate: get("expiry") } }
          : {}),
      };
    });
    const body = {
      offerId,
      acceptedTotal: checked.total,
      acceptTerms: f.get("acceptTerms") === "on",
      contact: { name: String(f.get("c.name") ?? ""), phone: String(f.get("c.phone") ?? ""), email: String(f.get("c.email") ?? "") },
      passengers,
    };
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/flights/hold", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.status === 409 && typeof data.total === "number") {
        setChecked({ ...checked, total: data.total, priceChanged: true });
        setRepriced(true);
        setError(data.error);
        setSubmitting(false);
        return;
      }
      if (res.ok || data.code) {
        router.push(`/ve-may-bay/don/${data.code}?t=${encodeURIComponent(data.token)}`);
        return;
      }
      setError(data.error ?? "Không giữ được chỗ.");
    } catch {
      setError("Mất kết nối, vui lòng thử lại.");
    }
    setSubmitting(false);
  }

  if (!checked) {
    return error ? (
      <p role="alert" className="mt-6 rounded bg-red-50 p-3 text-red-700">
        {error} <Link href="/ve-may-bay" className="underline">Tìm lại</Link>
      </p>
    ) : (
      <p className="mt-6 text-muted">Đang kiểm tra giá với hãng...</p>
    );
  }

  const input = "w-full rounded border border-black/15 px-3 py-2";
  const types: PaxType[] = [
    ...Array<PaxType>(checked.pax.adt).fill("ADT"),
    ...Array<PaxType>(checked.pax.chd).fill("CHD"),
    ...Array<PaxType>(checked.pax.inf).fill("INF"),
  ];

  return (
    <form onSubmit={onSubmit} className="mt-6 grid gap-6">
      <section className="rounded-lg border border-black/10 p-4">
        <h2 className="font-semibold">Chuyến bay</h2>
        {checked.offer.journeys.map((j) => (
          <p key={j.leg} className="mt-1 text-sm">{journeyLine(j)}</p>
        ))}
        <p className="mt-2 text-lg font-semibold text-brand">Tổng: {vnd.format(checked.total)}</p>
        {checked.priceChanged && (
          <p className="text-sm text-amber-700">Giá hãng vừa cập nhật, khác với lúc tìm ({vnd.format(checked.offer.totalPrice)}).</p>
        )}
      </section>

      <section className="rounded-lg border border-black/10 p-4 text-sm">
        <h2 className="font-semibold">Điều kiện vé</h2>
        {checked.offer.journeys.map((j) => (
          <div key={j.leg} className="mt-2">
            <p className="font-medium">{j.leg === 2 ? "Chiều về" : "Chiều đi"} {j.from} → {j.to}</p>
            <ul className="list-inside list-disc text-muted">
              {fareConditions(j).map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        ))}
        <p className="mt-2 text-xs text-muted">
          Phí đổi, hoàn cụ thể được báo trước khi thực hiện. Xem{" "}
          <Link href="/chinh-sach-doi-hoan-ve" target="_blank" className="underline">
            chính sách đổi, hủy và hoàn vé
          </Link>
          .
        </p>
      </section>

      <section className="rounded-lg border border-black/10 p-4">
        <h2 className="font-semibold">Người liên hệ</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="text-sm">Họ tên<input name="c.name" required autoComplete="name" className={input} /></label>
          <label className="text-sm">Điện thoại<input name="c.phone" required type="tel" autoComplete="tel" className={input} /></label>
          <label className="text-sm">Email<input name="c.email" required type="email" autoComplete="email" className={input} /></label>
        </div>
        <p className="mt-2 text-xs text-muted">Dùng để liên hệ về đơn và gửi vé sau khi xuất.</p>
      </section>

      {types.map((type, i) => (
        <section key={i} className="rounded-lg border border-black/10 p-4">
          <h2 className="font-semibold">Hành khách {i + 1} · {PAX_LABEL[type]}</h2>
          <p className="text-xs text-muted">Nhập đúng như trên giấy tờ tùy thân, có dấu hay không dấu đều được.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <label className="text-sm">
              Giới tính
              <select name={`p${i}.gender`} required className={input} defaultValue="M">
                <option value="M">Nam</option>
                <option value="F">Nữ</option>
              </select>
            </label>
            <label className="text-sm">Họ<input name={`p${i}.surname`} required placeholder="NGUYEN" className={input} /></label>
            <label className="text-sm">Tên đệm và tên<input name={`p${i}.givenName`} required placeholder="VAN AN" className={input} /></label>
            <label className="text-sm">
              Ngày sinh{type === "ADT" ? " (không bắt buộc)" : ""}
              <input name={`p${i}.dob`} type="date" required={type !== "ADT" || !checked.isDomestic} className={input} />
            </label>
          </div>
          {!checked.isDomestic && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label className="text-sm">Số hộ chiếu<input name={`p${i}.passport`} required className={input} /></label>
              <label className="text-sm">Quốc tịch<input name={`p${i}.national`} defaultValue="VNM" maxLength={3} className={input} /></label>
              <label className="text-sm">Hạn hộ chiếu<input name={`p${i}.expiry`} type="date" required className={input} /></label>
            </div>
          )}
        </section>
      ))}

      <section className="grid gap-2 text-sm">
        {checked.priceChanged && (
          <label className="flex items-start gap-2" key={`price-${checked.total}`}>
            <input type="checkbox" name="acceptPrice" required className="mt-1" />
            <span>
              Tôi đồng ý giá mới <strong>{vnd.format(checked.total)}</strong>
              {repriced ? " (hãng vừa cập nhật khi giữ chỗ)" : ""}.
            </span>
          </label>
        )}
        <label className="flex items-start gap-2">
          <input type="checkbox" name="acceptTerms" required className="mt-1" />
          <span>
            Tôi đã đọc điều kiện vé ở trên, đồng ý{" "}
            <Link href="/dieu-khoan-su-dung" target="_blank" className="underline">
              điều khoản sử dụng
            </Link>{" "}
            và{" "}
            <Link href="/chinh-sach-bao-mat" target="_blank" className="underline">
              chính sách bảo mật
            </Link>
            , và xác nhận thông tin hành khách đúng với giấy tờ tùy thân.
          </span>
        </label>
      </section>

      {error && <p role="alert" className="rounded bg-red-50 p-3 text-red-700">{error}</p>}
      {checked.holdOpen ? (
        <button disabled={submitting} className="rounded bg-brand px-4 py-2 text-white disabled:opacity-60 sm:w-56">
          {submitting ? "Đang giữ chỗ..." : "Giữ chỗ"}
        </button>
      ) : (
        <p className="rounded bg-amber-50 p-3 text-sm text-amber-800">Tính năng giữ chỗ trực tuyến chưa mở.</p>
      )}
      <p className="text-xs text-muted">Giữ chỗ chưa mất tiền. Chỗ được giữ tới hạn thanh toán hiển thị ở trang đơn.</p>
    </form>
  );
}
