/**
 * Biểu đồ cột một chuỗi (không cần thư viện): cột mảnh bo đầu 4px, cách nhau 2px, lưới mờ,
 * di chuột vào cột hiện giá trị; kèm bảng số liệu ẩn trong <details> cho trình đọc màn hình.
 */
export function BarChart({
  title,
  points,
  format,
  height = 160,
}: {
  title: string;
  points: { label: string; value: number }[];
  format: (n: number) => string;
  height?: number;
}) {
  const max = Math.max(1, ...points.map((p) => p.value));
  const total = points.reduce((s, p) => s + p.value, 0);
  const every = Math.ceil(points.length / 8);
  return (
    <figure className="rounded-lg border border-black/10 p-4">
      <figcaption className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{title}</span>
        <span className="text-muted">Tổng {format(total)}</span>
      </figcaption>
      <div
        role="img"
        aria-label={`${title}: ${points.map((p) => `${p.label} ${format(p.value)}`).join(", ")}`}
        className="relative mt-6 flex items-end gap-[2px] border-b border-black/20"
        style={{ height }}
      >
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-black/10" />
        <span aria-hidden className="absolute -top-4 left-0 text-[10px] text-muted">{format(max)}</span>
        {points.map((p) => (
          <div key={p.label} className="group relative flex h-full flex-1 items-end">
            <div
              className="w-full rounded-t-[4px] bg-brand/80 group-hover:bg-brand"
              style={{ height: p.value ? `${Math.max(2, (p.value / max) * 100)}%` : 0 }}
            />
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded bg-foreground px-2 py-1 text-xs text-white group-hover:block">
              {p.label}: {format(p.value)}
            </div>
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-1 flex gap-[2px] text-[10px] text-muted">
        {points.map((p, i) => (
          <span key={p.label} className="flex-1 overflow-visible whitespace-nowrap text-center">
            {i % every === 0 ? p.label : ""}
          </span>
        ))}
      </div>
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-muted">Xem bảng số</summary>
        <table className="mt-1 w-full">
          <tbody>
            {points.map((p) => (
              <tr key={p.label} className="border-t border-black/5">
                <td className="py-0.5">{p.label}</td>
                <td className="text-right tabular-nums">{format(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
