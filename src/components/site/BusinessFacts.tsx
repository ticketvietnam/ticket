import { getBusinessInfo, safeMoitUrl, type BusinessField } from "@/lib/site/business";

const PENDING = "Đang cập nhật";

/** Một trường thông tin doanh nghiệp, đọc từ cài đặt. Dùng trong Suspense. */
export async function BusinessValue({ field }: { field: BusinessField }) {
  const info = await getBusinessInfo();
  return <>{info[field] || PENDING}</>;
}

/** Khối thông tin doanh nghiệp đầy đủ (trang Thông tin doanh nghiệp, chân trang pháp lý). */
export async function BusinessFacts() {
  const info = await getBusinessInfo();
  const moit = safeMoitUrl(info.moitNoticeUrl);
  const rows: [string, string][] = [
    ["Tên doanh nghiệp", info.legalName],
    ["Tên thương mại", info.brandName || "ticketvietnam"],
    ["Mã số doanh nghiệp", info.taxCode],
    ["Đăng ký kinh doanh", info.licenseInfo],
    ["Trụ sở", info.address],
    ["Người đại diện", info.representative],
    ["Điện thoại", info.phone],
    ["Email", info.email],
    ["Giờ hỗ trợ", info.supportHours],
  ];
  return (
    <>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd>{v || PENDING}</dd>
          </div>
        ))}
      </dl>
      {moit && (
        <p className="mt-3">
          <a href={moit} target="_blank" rel="noopener noreferrer" className="text-brand underline">
            Đã thông báo website với Bộ Công Thương
          </a>
        </p>
      )}
    </>
  );
}
