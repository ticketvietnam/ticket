// Chạy bản build standalone cho kiểm thử: chép static/public vào cạnh server.js rồi khởi động.
import { cpSync, existsSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";

if (!existsSync(".next/standalone/server.js")) {
  console.error("Chưa có bản build: chạy pnpm build trước.");
  process.exit(1);
}
// DB sạch trước khi server chạy (webServer của Playwright khởi động trước globalSetup).
execFileSync("node_modules/.bin/tsx", ["e2e/prepare-db.ts"], { stdio: "inherit", env: { ...process.env, E2E_DATABASE_URL: process.env.DATABASE_URL } });
cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
if (existsSync("public")) cpSync("public", ".next/standalone/public", { recursive: true });
const child = spawn(process.execPath, ["server.js"], { cwd: ".next/standalone", stdio: "inherit", env: process.env });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code) => process.exit(code ?? 0));
