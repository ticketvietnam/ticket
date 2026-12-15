import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { enqueueOrderEmail } from "@/lib/email/outbox";
import { saveEmailLayout } from "@/lib/email/layout-admin";
import { queueDepartureReminders } from "@/lib/email/reminders";
import { heldOrder } from "./helpers";

const localVN = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 19);

describe("email nhắc chuyến bay và mẫu email", () => {
  it("nhắc mỗi chặng một lần khi còn 3–26 giờ, kèm link in vé; chưa xuất vé thì không nhắc", async () => {
    const now = new Date();
    const a = await heldOrder("a@vidu.vn");
    const b = await heldOrder("b@vidu.vn");
    const itin = a.itinerary as { journeys: { departAt: string; leg: number }[] };
    itin.journeys[0].departAt = localVN(new Date(now.getTime() + 20 * 3_600_000));
    await db().flightOrder.update({ where: { id: a.id }, data: { status: "ISSUED", issuedAt: now, itinerary: itin } });
    await db().flightOrder.update({ where: { id: b.id }, data: { itinerary: itin } }); // vẫn HELD

    expect(await queueDepartureReminders(now)).toBe(1);
    expect(await queueDepartureReminders(now)).toBe(0); // không gửi lại
    const mail = await db().emailOutbox.findFirstOrThrow({ where: { orderId: a.id, kind: "remind:leg1" } });
    expect(mail.subject).toContain("Nhắc chuyến bay");
    expect(mail.text).toContain("/mat-ve?t=");
    expect(mail.text).toContain("Làm thủ tục trực tuyến");

    // Chặng còn hơn 26 giờ: chưa nhắc.
    itin.journeys[0].departAt = localVN(new Date(now.getTime() + 40 * 3_600_000));
    await db().flightOrder.update({ where: { id: b.id }, data: { status: "ISSUED", itinerary: itin } });
    expect(await queueDepartureReminders(now)).toBe(0);
  });

  it("chủ sửa đầu/chân email, email xếp sau đó dùng mẫu mới; quản trị thường bị từ chối", async () => {
    expect(await saveEmailLayout({ email: "nv@vidu.vn", role: "admin" }, { header: "X", footer: "Y" })).toMatch(/chủ/);
    expect(await saveEmailLayout({ email: "chu@vidu.vn", role: "owner" }, { header: "ticketvietnam", footer: "Hotline 1900 0000" })).toBeNull();
    const a = await heldOrder("a@vidu.vn");
    await enqueueOrderEmail(db(), a.id, "hold");
    const mail = await db().emailOutbox.findFirstOrThrow({ where: { orderId: a.id, kind: "hold" } });
    expect(mail.text).toContain("Hotline 1900 0000");
    expect(await db().auditLog.count({ where: { action: "settings.email" } })).toBe(1);
  });
});
