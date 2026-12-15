import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/ActionForm";
import { vnd } from "@/components/flights/format";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { FEE_SCOPES, pickRule, SCOPE_LABEL, type FeeRule, type FeeScope } from "@/lib/pricing/fees";
import { createRuleAction, deleteRuleAction, toggleRuleAction, updateRuleAction } from "./actions";

export const metadata: Metadata = { title: "Phí dịch vụ", robots: { index: false } };

const box = "rounded border border-black/15 px-2 py-1";
const btn = "rounded border border-black/20 px-2 py-0.5 text-xs hover:bg-black/5";
const day = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
/** Ngày theo giờ Việt Nam dạng YYYY-MM-DD cho ô date. */
const isoDay = (d: Date | null) => (d ? new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10) : "");

export default function FeePage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <p className="text-sm">
        <Link href="/quan-tri" className="underline">← Quản trị</Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold">Phí dịch vụ</h1>
      <p className="mt-1 max-w-3xl text-sm text-muted">
        Giá khách thấy = giá nhập Tripota + phí dịch vụ. Mức phí tính cho mỗi khách mỗi chiều bay (khứ hồi tính hai lần).
        Mỗi lựa chọn chuyến áp một chính sách khớp cụ thể nhất: hãng cụ thể trước “mọi hãng”, nội địa/quốc tế trước “mọi chặng”,
        rồi số ưu tiên lớn hơn. Không chính sách nào khớp thì phí bằng 0.
      </p>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <Panel />
      </Suspense>
    </main>
  );
}

function RuleFields({ r }: { r?: FeeRule }) {
  return (
    <>
      <label>
        Tên
        <input name="name" required defaultValue={r?.name} placeholder="Nội địa mặc định" className={`block w-48 ${box}`} />
      </label>
      <label>
        Hãng
        <input name="airline" defaultValue={r?.airline ?? ""} placeholder="trống = mọi hãng" maxLength={2} className={`block w-36 ${box}`} />
      </label>
      <label>
        Phạm vi
        <select name="scope" defaultValue={r?.scope ?? "ALL"} className={`block ${box}`}>
          {FEE_SCOPES.map((s) => (
            <option key={s} value={s}>{SCOPE_LABEL[s]}</option>
          ))}
        </select>
      </label>
      <label>
        Người lớn (đ)
        <input name="adt" required inputMode="numeric" defaultValue={r?.adt ?? ""} className={`block w-28 ${box}`} />
      </label>
      <label>
        Trẻ em (đ)
        <input name="chd" required inputMode="numeric" defaultValue={r?.chd ?? ""} className={`block w-28 ${box}`} />
      </label>
      <label>
        Em bé (đ)
        <input name="inf" required inputMode="numeric" defaultValue={r?.inf ?? "0"} className={`block w-28 ${box}`} />
      </label>
      <label>
        Hiệu lực từ
        <input name="validFrom" type="date" defaultValue={isoDay(r?.validFrom ?? null)} className={`block ${box}`} />
      </label>
      <label>
        Đến hết
        <input name="validTo" type="date" defaultValue={isoDay(r?.validTo ?? null)} className={`block ${box}`} />
      </label>
      <label>
        Ưu tiên
        <input name="priority" inputMode="numeric" defaultValue={r?.priority ?? 0} className={`block w-16 ${box}`} />
      </label>
    </>
  );
}

async function Panel() {
  const admin = await requireAdmin({ can: "finance" });
  const owner = admin.role === "owner";
  const now = new Date();
  const [rules, stats] = await Promise.all([
    db().serviceFeeRule.findMany({ orderBy: [{ active: "desc" }, { createdAt: "asc" }] }),
    db().flightOrder.aggregate({
      where: { isInternal: false, mode: "live", paidAt: { gte: new Date(now.getTime() - 30 * 86_400_000) } },
      _sum: { serviceFee: true, totalAmount: true },
      _count: true,
    }),
  ]);
  // Chính sách đang áp cho các trường hợp hay gặp, để chủ kiểm tra nhanh.
  const sample = (airline: string | null, domestic: boolean) => pickRule(rules, airline, domestic, now);
  const cases: [string, FeeRule | null][] = [
    ["VJ nội địa", sample("VJ", true)],
    ["VN nội địa", sample("VN", true)],
    ["Hãng khác nội địa", sample("QH", true)],
    ["Quốc tế", sample("VN", false)],
  ];

  return (
    <>
      <p className="mt-4 text-sm">
        30 ngày qua (đơn thật đã thu tiền): {stats._count} đơn, phí dịch vụ {vnd.format(stats._sum.serviceFee ?? 0)} trên doanh thu{" "}
        {vnd.format(stats._sum.totalAmount ?? 0)}.
      </p>

      <h2 className="mt-6 font-semibold">Đang áp</h2>
      <ul className="mt-2 grid gap-2 text-sm sm:grid-cols-4">
        {cases.map(([label, r]) => (
          <li key={label} className="rounded-lg border border-black/10 p-3">
            <div className="text-muted">{label}</div>
            {r ? (
              <div>
                <strong>{vnd.format(r.adt)}</strong>/người lớn/chiều
                <div className="text-xs text-muted">{r.name}</div>
              </div>
            ) : (
              <div>Không có phí</div>
            )}
          </li>
        ))}
      </ul>

      {owner ? (
        <>
          <h2 className="mt-8 font-semibold">Thêm chính sách</h2>
          <ActionForm action={createRuleAction} className="mt-2 flex flex-wrap items-end gap-2 text-sm">
            <RuleFields />
            <button className="rounded bg-brand px-3 py-1.5 text-white">Thêm</button>
          </ActionForm>
        </>
      ) : (
        <p className="mt-6 text-sm text-muted">Chỉ tài khoản chủ được sửa chính sách phí.</p>
      )}

      <h2 className="mt-8 font-semibold">Danh sách</h2>
      {rules.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Chưa có chính sách nào: khách đang mua đúng giá nhập.</p>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-sm [&_td]:pr-3 [&_th]:pr-3">
            <thead className="text-muted">
              <tr>
                <th className="py-1">Tên</th>
                <th>Hãng</th>
                <th>Phạm vi</th>
                <th className="text-right">Người lớn</th>
                <th className="text-right">Trẻ em</th>
                <th className="text-right">Em bé</th>
                <th>Hiệu lực</th>
                <th>Ưu tiên</th>
                <th>Trạng thái</th>
                {owner && <th>Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => {
                const expired = r.validTo !== null && r.validTo < now;
                return (
                  <tr key={r.id} className={`border-t border-black/10 align-top ${r.active && !expired ? "" : "text-muted"}`}>
                    <td className="py-2">
                      {r.name}
                      <span className="block text-xs text-muted">{r.updatedBy ?? r.createdBy}</span>
                    </td>
                    <td className="py-2">{r.airline ?? "Mọi hãng"}</td>
                    <td className="py-2">{SCOPE_LABEL[r.scope as FeeScope] ?? r.scope}</td>
                    <td className="py-2 text-right tabular-nums">{vnd.format(r.adt)}</td>
                    <td className="py-2 text-right tabular-nums">{vnd.format(r.chd)}</td>
                    <td className="py-2 text-right tabular-nums">{vnd.format(r.inf)}</td>
                    <td className="py-2">
                      {!r.validFrom && !r.validTo
                        ? "Luôn"
                        : `${r.validFrom ? day.format(r.validFrom) : "…"} – ${r.validTo ? day.format(r.validTo) : "…"}`}
                      {expired && <span className="block text-xs">Đã hết hạn</span>}
                    </td>
                    <td className="py-2">{r.priority}</td>
                    <td className="py-2">{r.active ? "Bật" : "Tắt"}</td>
                    {owner && (
                      <td className="space-y-1 py-2">
                        <ActionForm action={toggleRuleAction}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="active" value={r.active ? "false" : "true"} />
                          <button className={btn}>{r.active ? "Tắt" : "Bật"}</button>
                        </ActionForm>
                        <details>
                          <summary className="cursor-pointer text-xs underline">Sửa</summary>
                          <ActionForm action={updateRuleAction} className="mt-2 flex w-[40rem] flex-wrap items-end gap-2">
                            <input type="hidden" name="id" value={r.id} />
                            <RuleFields r={r} />
                            <button className="rounded bg-brand px-3 py-1 text-white">Lưu</button>
                          </ActionForm>
                        </details>
                        <ActionForm action={deleteRuleAction} confirm={`Xóa “${r.name}”? Đơn đã đặt vẫn giữ phí cũ.`}>
                          <input type="hidden" name="id" value={r.id} />
                          <button className={btn}>Xóa</button>
                        </ActionForm>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted">
        Đổi chính sách chỉ ảnh hưởng lượt tìm sau đó; đơn đã giữ chỗ giữ nguyên giá. Mọi thay đổi được ghi vào{" "}
        <Link href="/quan-tri/nhat-ky" className="underline">nhật ký</Link>.
      </p>
    </>
  );
}
