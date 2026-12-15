/**
 * Tạo hoặc đặt lại mật khẩu tài khoản quản trị. Mật khẩu được hỏi trên terminal,
 * không bao giờ truyền qua tham số dòng lệnh (sẽ lộ trong lịch sử shell).
 *
 *   pnpm admin:create <email> <owner|admin>
 *   (server) docker compose --profile migrate run --rm -it migrate \
 *              node_modules/.bin/tsx src/scripts/create-admin.ts <email> owner
 */
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { db } from "../lib/db";
import { hashPassword, MIN_PASSWORD_LENGTH } from "../lib/password";

function askHidden(question: string): Promise<string> {
  let muted = false;
  const output = new Writable({
    write(chunk, enc, cb) {
      if (!muted) process.stdout.write(chunk, enc);
      cb();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    muted = true;
  });
}

async function main() {
  const [emailArg, roleArg = "admin"] = process.argv.slice(2);
  const email = emailArg?.trim().toLowerCase();
  if (!email || !/^[^@\s]+@[^@\s]+$/.test(email) || !["owner", "admin", "accountant", "support"].includes(roleArg)) {
    console.error("Cách dùng: create-admin <email> <owner|admin>");
    process.exit(1);
  }
  if (!process.stdin.isTTY) {
    console.error("Cần chạy trong terminal tương tác (docker compose run -it ...).");
    process.exit(1);
  }
  const pw = await askHidden(`Mật khẩu cho ${email} (ít nhất ${MIN_PASSWORD_LENGTH} ký tự): `);
  if (pw.length < MIN_PASSWORD_LENGTH) {
    console.error("Mật khẩu quá ngắn.");
    process.exit(1);
  }
  const again = await askHidden("Nhập lại mật khẩu: ");
  if (pw !== again) {
    console.error("Hai lần nhập không khớp.");
    process.exit(1);
  }
  const passwordHash = await hashPassword(pw);
  const user = await db().adminUser.upsert({
    where: { email },
    create: { email, passwordHash, role: roleArg },
    // Lệnh trên server là đường khôi phục cuối cùng: mở khóa và bỏ cờ mật khẩu tạm.
    update: { passwordHash, role: roleArg, disabledAt: null, mustChangePassword: false },
  });
  // Đổi mật khẩu thì đăng xuất mọi phiên cũ.
  await db().adminSession.deleteMany({ where: { userId: user.id } });
  console.log(`Đã lưu tài khoản ${email} (${roleArg}).`);
  await db().$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
