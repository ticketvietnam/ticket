import { PgBoss } from "pg-boss";

/**
 * Worker chạy nền (container riêng, cùng image công cụ).
 * Hiện chỉ có nhịp tim mỗi 5 phút; các việc giữ chỗ, email, đối soát, sao lưu sẽ thêm sau.
 */
async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");

  const boss = new PgBoss({ connectionString });
  boss.on("error", (err) => console.error("[worker] pg-boss error", err));
  await boss.start();

  await boss.createQueue("heartbeat");
  await boss.schedule("heartbeat", "*/5 * * * *");
  await boss.work("heartbeat", async () => {
    console.log(`[worker] heartbeat ${new Date().toISOString()}`);
  });

  console.log("[worker] started");

  const stop = async () => {
    console.log("[worker] stopping");
    await boss.stop({ graceful: true });
    process.exit(0);
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
