import { execSync } from "node:child_process";
import pg from "pg";
import { hashPassword } from "../src/lib/password";
import { E2E_ADMIN } from "./fixtures";

/** Chạy trước khi khởi động server kiểm thử (e2e/serve.mjs). Dựng DB sạch: migrate, xóa trắng, bật công tắc tìm/giữ chỗ, tạo tài khoản chủ để thử trang quản trị. */
async function prepare() {
  const url = process.env.E2E_DATABASE_URL;
  if (!url) throw new Error("Thiếu E2E_DATABASE_URL (DB riêng cho kiểm thử trình duyệt).");
  if (!/e2e|test/i.test(new URL(url).pathname)) throw new Error("E2E_DATABASE_URL phải là DB có chữ 'e2e' hoặc 'test' trong tên.");

  execSync("node_modules/.bin/prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url }, stdio: "inherit" });

  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    const { rows } = await db.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
    );
    if (rows.length) await db.query(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
    for (const key of ["flight.search", "tripota.book"]) {
      await db.query(`INSERT INTO "FeatureFlag"(key, enabled, "updatedAt") VALUES ($1, true, now())`, [key]);
    }
    await db.query(`INSERT INTO "AdminUser"(id, email, "passwordHash", role) VALUES (gen_random_uuid()::text, $1, $2, 'owner')`, [
      E2E_ADMIN.email,
      await hashPassword(E2E_ADMIN.password),
    ]);
  } finally {
    await db.end();
  }
}

prepare().catch((err) => {
  console.error(err);
  process.exit(1);
});
