import { PgBoss } from "pg-boss";
import { expireHolds } from "../lib/booking/orders";

/**
 * Worker chạy nền (container riêng, cùng image công cụ).
 * - heartbeat: nhịp tim mỗi 5 phút.
 * - expire-holds: mỗi 5 phút hủy chỗ giữ chưa thanh toán sắp hết hạn (trước 15 phút).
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

  await boss.createQueue("expire-holds");
  await boss.schedule("expire-holds", "*/5 * * * *");
  await boss.work("expire-holds", async () => {
    const n = await expireHolds();
    if (n) console.log(`[worker] đã hủy ${n} chỗ giữ hết hạn`);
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
