import { afterAll, beforeEach, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("Thiếu TEST_DATABASE_URL (DB riêng cho test, ví dụ postgresql://tvn:tvn@localhost:5432/tvn_test)");
if (!/test/i.test(new URL(url).pathname)) throw new Error("TEST_DATABASE_URL phải là DB có chữ 'test' trong tên: test xóa trắng mọi bảng.");
process.env.DATABASE_URL = url;
process.env.TRIPOTA_MODE = "mock";
for (const k of ["RESEND_API_KEY", "TELEGRAM_BOT_TOKEN", "VNPAY_TMN_CODE", "VNPAY_HASH_SECRET", "PAYOS_CLIENT_ID", "PAYOS_API_KEY", "PAYOS_CHECKSUM_KEY"]) {
  delete process.env[k];
}

// Route handler gọi connection() của Next; ngoài Next thì bỏ qua.
vi.mock("next/server", async (orig) => ({ ...(await orig<object>()), connection: async () => {} }));

const { db } = await import("@/lib/db");

beforeEach(async () => {
  const tables = await db().$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length) await db().$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
});

afterAll(async () => {
  await db().$disconnect();
});
