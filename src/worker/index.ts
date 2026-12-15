import { PgBoss } from "pg-boss";
import { issuePaidOrders, recheckUncertainIssues } from "../lib/booking/issue";
import { expireHolds } from "../lib/booking/orders";
import { sendPendingEmails } from "../lib/email/outbox";
import { queueDepartureReminders } from "../lib/email/reminders";
import { checkAndAlert } from "../lib/ops/alerts";
import { flagAdjustments, issuePendingInvoices, skipCancelled } from "../lib/invoice";
import { purgeExpiredOffers } from "../lib/tripota";
import { recordHeartbeat } from "../lib/ops/health";

/**
 * Worker chạy nền (container riêng, cùng image công cụ).
 * - heartbeat: nhịp tim mỗi 5 phút, ghi vào AppSetting để /api/health?worker=1 kiểm tra.
 * - expire-holds: mỗi 5 phút hủy chỗ giữ chưa thanh toán sắp hết hạn (trước 15 phút).
 * - issue-tickets: mỗi phút xuất vé đơn đã thanh toán (khi công tắc xuất vé bật, trong hạn mức).
 * - check-alerts: mỗi 5 phút soát đơn bất thường về tiền, báo Telegram (chưa có khóa thì chỉ ghi log).
 * - issue-invoices: mỗi 5 phút lập hóa đơn điện tử cho đơn đã xuất vé quá thời gian chờ.
 * - purge-offers: mỗi 30 phút xóa lựa chọn chuyến bay đã quá 20 phút.
 * - recheck-issues: mỗi 5 phút đọc lại trên hãng các đơn xuất vé chưa rõ kết quả; đã xuất thì ghi nhận vé.
 * - remind-departures: mỗi 30 phút xếp email nhắc chuyến bay trong khoảng 3–26 giờ tới, kèm link làm thủ tục của hãng.
 * - send-emails: mỗi phút gửi email trong hộp thư đi (chưa có RESEND_API_KEY thì chỉ ghi log).
 */
async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");

  const boss = new PgBoss({ connectionString });
  boss.on("error", (err) => console.error("[worker] pg-boss error", err));
  await boss.start();
  await recordHeartbeat();

  await boss.createQueue("heartbeat");
  await boss.schedule("heartbeat", "*/5 * * * *");
  await boss.work("heartbeat", async () => {
    await recordHeartbeat();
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

  await boss.createQueue("recheck-issues");
  await boss.schedule("recheck-issues", "*/5 * * * *");
  await boss.work("recheck-issues", async () => {
    const n = await recheckUncertainIssues();
    if (n) console.log(`[worker] đã xác nhận ${n} đơn xuất vé chưa rõ kết quả`);
  });

  await boss.createQueue("send-emails");
  await boss.schedule("send-emails", "* * * * *");
  await boss.work("send-emails", async () => {
    const n = await sendPendingEmails();
    if (n) console.log(`[worker] đã gửi ${n} email`);
  });

  await boss.createQueue("remind-departures");
  await boss.schedule("remind-departures", "*/30 * * * *");
  await boss.work("remind-departures", async () => {
    const n = await queueDepartureReminders();
    if (n) console.log(`[worker] đã xếp ${n} email nhắc chuyến bay`);
  });

  await boss.createQueue("check-alerts");
  await boss.schedule("check-alerts", "*/5 * * * *");
  await boss.work("check-alerts", async () => {
    const n = await checkAndAlert();
    if (n) console.log(`[worker] đã gửi ${n} cảnh báo`);
  });

  await boss.createQueue("issue-invoices");
  await boss.schedule("issue-invoices", "*/5 * * * *");
  await boss.work("issue-invoices", async () => {
    await skipCancelled();
    const adj = await flagAdjustments();
    if (adj) console.log(`[worker] ${adj} hóa đơn cần điều chỉnh do hoàn tiền`);
    const n = await issuePendingInvoices();
    if (n) console.log(`[worker] đã lập ${n} hóa đơn`);
  });

  await boss.createQueue("purge-offers");
  await boss.schedule("purge-offers", "*/30 * * * *");
  await boss.work("purge-offers", async () => {
    const n = await purgeExpiredOffers();
    if (n) console.log(`[worker] đã xóa ${n} lựa chọn chuyến bay hết hạn`);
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
