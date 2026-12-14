import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Không dùng env() vì `prisma generate` (lúc cài và lúc build image) chạy khi chưa có DATABASE_URL.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
