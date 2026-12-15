import Link from "next/link";
import { routePath, type FlightRoute } from "@/lib/flights/routes";

/** Lưới liên kết tới trang chặng bay (liên kết nội bộ cho SEO, không cần JavaScript). */
export function RouteLinks({ title, routes, label = "both" }: { title: string; routes: FlightRoute[]; label?: "both" | "to" | "from" }) {
  if (!routes.length) return null;
  return (
    <section className="mt-10">
      <h2 className="font-semibold">{title}</h2>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3 lg:grid-cols-4">
        {routes.map((r) => (
          <li key={r.slug}>
            <Link href={routePath(r)} className="text-brand hover:underline">
              {label === "to" ? `Đi ${r.to.city}` : label === "from" ? `Từ ${r.from.city}` : `${r.from.city} đi ${r.to.city}`}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
