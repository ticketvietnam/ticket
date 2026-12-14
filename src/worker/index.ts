import { PgBoss } from "pg-boss";
import { issuePaidOrders } from "../lib/booking/issue";
import { expireHolds } from "../lib/booking/orders";
import { sendPendingEmails } from "../lib/email/outbox";

/**
 * Worker chạy nền (container riêng, cùng image công cụ).
 * - heartbeat: nhịp tim mỗi 5 phút.
 * - expire-holds: mỗi 5 phút hủy chỗ giữ chưa thanh toán sắp hết hạn (trước 15 phút).
 * - issue-tickets: mỗi phút xuất vé đơn đã thanh toán (khi công tắc xuất vé bật, trong hạn mức).
 * - send-emails: mỗi phút gửi email trong hộp thư đi (chưa có RESEND_API_KEY thì chỉ ghi log).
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

  await boss.createQueue("issue-tickets");
  await boss.schedule("issue-tickets", "* * * * *");
  await boss.work("issue-tickets", async () => {
    const n = await issuePaidOrders();
    if (n) console.log(`[worker] đã xuất vé ${n} đơn`);
  });

  await boss.createQueue("send-emails");
  await boss.schedule("send-emails", "* * * * *");
  await boss.work("send-emails", async () => {
    const n = await sendPendingEmails();
    if (n) console.log(`[worker] đã gửi ${n} email`);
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
