/**
 * Chỗ giữ cho ô tìm chuyến trong lúc chờ trình duyệt dựng (FlightSearch đọc URL nên chỉ dựng ở client).
 * Cao đúng bằng ô tìm thật ở từng cỡ màn hình để nội dung bên dưới không bị đẩy xuống (CLS).
 * Đổi bố cục ô tìm thì cập nhật chiều cao ở đây; e2e/perf.spec.ts sẽ báo nếu lệch nhiều.
 */
export function SearchSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="h-[383px] animate-pulse rounded-2xl bg-white shadow-lg ring-1 ring-black/5 sm:h-[332px] lg:h-36"
    />
  );
}
