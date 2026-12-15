import { defineConfig, devices } from "@playwright/test";

/**
 * Kiểm thử trình duyệt trên bản build thật (next build, standalone) với dữ liệu mẫu Tripota.
 * Cần E2E_DATABASE_URL trỏ tới DB riêng có chữ "e2e" hoặc "test" trong tên: mỗi lần chạy bị xóa trắng.
 *   pnpm build && pnpm e2e
 */
const PORT = Number(process.env.E2E_PORT ?? 3200);
const DB = process.env.E2E_DATABASE_URL ?? "";
if (!DB) throw new Error("Thiếu E2E_DATABASE_URL (DB riêng cho kiểm thử trình duyệt, bị xóa trắng mỗi lần chạy).");

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "vi-VN",
    timezoneId: "Asia/Ho_Chi_Minh",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /perf/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /smoke/ },
    // Ngân sách tốc độ: điện thoại, CPU và mạng bị làm chậm (xem e2e/perf.spec.ts).
    { name: "perf", use: { ...devices["Pixel 7"] }, testMatch: /perf/ },
  ],
  webServer: {
    command: "node e2e/serve.mjs",
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      PORT: String(PORT),
      HOSTNAME: "127.0.0.1",
      DATABASE_URL: DB,
      TRIPOTA_MODE: "mock",
      APP_URL: `http://localhost:${PORT}`,
      NODE_ENV: "production",
    },
  },
});
