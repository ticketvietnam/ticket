import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Test tích hợp với PostgreSQL thật: pnpm test:db.
 * Cần TEST_DATABASE_URL trỏ tới một DB riêng cho test (tên có chữ "test"): mọi bảng bị xóa trắng trước mỗi test.
 */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    setupFiles: ["tests/integration/setup.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
