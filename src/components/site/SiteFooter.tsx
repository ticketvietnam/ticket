import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LegalLinks } from "@/components/site/LegalLinks";
import { getBusinessInfo, safeMoitUrl } from "@/lib/site/business";

/**
 * Chân trang công khai: thông tin doanh nghiệp bắt buộc theo NĐ về TMĐT (tên, MST, địa chỉ, liên hệ),
 * liên kết thông báo Bộ Công Thương và các trang pháp lý.
 */
export function SiteFooter({ children }: { children?: React.ReactNode }) {
  return (
    <footer className="border-t border-black/10 bg-black/[0.02]">
      {children}
      <div className="mx-auto max-w-5xl px-4 py-4 text-xs leading-relaxed text-muted">
        <Suspense fallback={<p>ticketvietnam</p>}>
          <BusinessLine />
        </Suspense>
      </div>
      <LegalLinks />
    </footer>
  );
}

async function BusinessLine() {
  await connection();
  const b = await getBusinessInfo();
  const moit = safeMoitUrl(b.moitNoticeUrl);
  const parts = [
    b.legalName || "ticketvietnam",
    b.taxCode && `MST ${b.taxCode}`,
    b.address,
  ].filter(Boolean);
  const contact = [b.phone && `Hotline ${b.phone}`, b.email, b.supportHours].filter(Boolean);
  return (
    <>
      <p>{parts.join(" · ")}</p>
      {contact.length > 0 && <p>{contact.join(" · ")}</p>}
      <p>
        {moit ? (
          <a href={moit} target="_blank" rel="noopener noreferrer" className="underline hover:text-brand">
            Đã thông báo website với Bộ Công Thương
          </a>
        ) : (
          <Link href="/thong-tin-doanh-nghiep" className="underline hover:text-brand">
            Thông tin doanh nghiệp
          </Link>
        )}
      </p>
    </>
  );
}

/** Số hotline ở đầu trang (ẩn khi chưa điền). */
export async function HotlineLink() {
  await connection();
  const { phone } = await getBusinessInfo();
  if (!phone) return null;
  return (
    <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="hidden text-sm text-muted hover:text-brand sm:inline">
      Hotline {phone}
    </a>
  );
}
