export function ComingSoon({ name }: { name: string }) {
  return (
    <section className="py-16 text-center">
      <h1 className="text-2xl font-semibold">{name}</h1>
      <p className="mt-2 text-muted">Sắp ra mắt. Trong lúc chờ, bạn có thể đặt vé máy bay.</p>
    </section>
  );
}
