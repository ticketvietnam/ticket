import Link from "next/link";

export function ComingSoon({ name }: { name: string }) {
  return (
    <section className="py-16 text-center">
      <h1 className="text-2xl font-semibold">{name}</h1>
      <p className="mt-2 text-muted">Sắp ra mắt. Trong lúc chờ, bạn có thể đặt vé máy bay.</p>
      <Link href="/ve-may-bay" className="mt-6 inline-block rounded bg-brand px-4 py-2 text-sm text-white">
        Tìm vé máy bay
      </Link>
    </section>
  );
}
