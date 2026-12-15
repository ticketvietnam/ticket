import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Hộp thư đi", robots: { index: false } };

const fmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
const KIND: Record<string, string> = { hold: "Giữ chỗ", paid: "Đã thanh toán", issued: "Vé điện tử", refund: "Hoàn tiền" };
const STATUS: Record<string, string> = { PENDING: "chờ gửi", SENT: "đã gửi", FAILED: "lỗi", LOGGED: "chỉ ghi log" };

/**
 * Xem email và cảnh báo Telegram hệ thống đã tạo, kể cả khi chưa có Resend/Telegram.
 * Dùng để duyệt nội dung email (UI5) và kiểm tra cảnh báo mà không cần tài khoản thật.
 */
export default function OutboxPage(props: PageProps<"/quan-tri/hop-thu">) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <p className="text-sm">
        <Link href="/quan-tri" className="underline">← Quản trị</Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold">Hộp thư đi và cảnh báo</h1>
      <Suspense fallback={<p className="mt-6 text-muted">Đang tải...</p>}>
        <Outbox {...props} />
      </Suspense>
    </main>
  );
}

async function Outbox({ searchParams }: PageProps<"/quan-tri/hop-thu">) {
  await requireAdmin({ can: "system" });
  const sp = await searchParams;
  const selectedId = typeof sp.id === "string" ? sp.id : null;
  const [emails, alerts] = await Promise.all([
    db().emailOutbox.findMany({
      orderBy: { createdAt: "desc" },
      take: 60,
      select: { id: true, kind: true, to: true, subject: true, status: true, createdAt: true, order: { select: { code: true } } },
    }),
    db().alert.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  const currentId = selectedId ?? emails[0]?.id ?? null;
  const current = currentId ? await db().emailOutbox.findUnique({ where: { id: currentId } }) : null;
  const resend = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  const telegram = Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);

  return (
    <>
      <p className="mt-2 text-sm text-muted">
        Resend: {resend ? "đã cấu hình" : "chưa cấu hình, email chỉ ghi lại ở đây"} · Telegram:{" "}
        {telegram ? "đã cấu hình" : "chưa cấu hình, cảnh báo chỉ ghi lại ở đây"}
      </p>

      <h2 className="mt-6 font-semibold">Email</h2>
      {emails.length === 0 ? (
        <p className="mt-2 text-muted">Chưa có email nào. Đặt thử một đơn hoặc chạy lệnh tạo đơn mẫu.</p>
      ) : (
        <div className="mt-3 grid gap-4 md:grid-cols-[320px_1fr]">
          <ul className="max-h-[640px] divide-y divide-black/10 overflow-y-auto rounded-lg border border-black/10 text-sm">
            {emails.map((m) => (
              <li key={m.id}>
                <Link
                  href={`/quan-tri/hop-thu?id=${m.id}`}
                  className={`block p-2 ${m.id === currentId ? "bg-black/5" : "hover:bg-black/5"}`}
                >
                  <div className="font-medium">{m.subject}</div>
                  <div className="text-xs text-muted">
                    {KIND[m.kind] ?? m.kind} · {m.order?.code ?? "—"} · {m.to} · {STATUS[m.status] ?? m.status} ·{" "}
                    {fmt.format(m.createdAt)}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {current && (
            <div className="rounded-lg border border-black/10">
              <div className="border-b border-black/10 p-3 text-sm">
                <div><span className="text-muted">Tới:</span> {current.to}</div>
                <div><span className="text-muted">Tiêu đề:</span> {current.subject}</div>
                {current.lastError && <div className="text-red-700">Lỗi: {current.lastError}</div>}
              </div>
              {/* sandbox rỗng: không chạy script, không điều hướng trang quản trị. */}
              <iframe title="Nội dung email" sandbox="" srcDoc={current.html} className="h-[560px] w-full bg-white" />
              <details className="border-t border-black/10 p-3 text-sm">
                <summary className="cursor-pointer text-muted">Bản chữ thường</summary>
                <pre className="mt-2 whitespace-pre-wrap">{current.text}</pre>
              </details>
            </div>
          )}
        </div>
      )}

      <h2 className="mt-8 font-semibold">Cảnh báo Telegram</h2>
      {alerts.length === 0 ? (
        <p className="mt-2 text-muted">Chưa có cảnh báo nào.</p>
      ) : (
        <ul className="mt-3 divide-y divide-black/10 rounded-lg border border-black/10 text-sm">
          {alerts.map((a) => (
            <li key={a.id} className="p-2">
              <pre className="whitespace-pre-wrap font-sans">{a.message}</pre>
              <div className="text-xs text-muted">
                {fmt.format(a.createdAt)} · {STATUS[a.status] ?? a.status}
                {a.lastError && ` · ${a.lastError}`}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
