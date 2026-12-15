import { afterEach, describe, expect, it } from "vitest";
import { resendMailer } from "@/lib/email/outbox";
import { checkinLines, escapeHtml, renderOrderEmail, type OrderForEmail } from "@/lib/email/templates";

const order: OrderForEmail = {
  code: "TVNABC123",
  bookingCode: "XYZ789",
  holdExpiresAt: new Date("2026-12-15T05:00:00Z"),
  totalAmount: 1_540_000,
  contactName: "Nguyễn <Văn> A",
  itinerary: {
    journeys: [
      { leg: 1, from: "HAN", to: "SGN", departAt: "2026-12-20T07:00:00+07:00", arriveAt: "2026-12-20T09:10:00+07:00", flightNumbers: ["VN213"], fareClass: "E", handBaggage: "10kg", freeBaggage: "23kg" },
    ],
  },
  passengers: [{ surname: "NGUYEN", givenName: "VAN A", type: "ADT" }],
  tickets: [{ ticketNumber: "7382100000001", surname: "NGUYEN", givenName: "VAN A" }],
};

describe("mẫu email", () => {
  it("thoát HTML từ dữ liệu khách", () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
    const m = renderOrderEmail("hold", order, null);
    expect(m.html).toContain("Nguyễn &lt;Văn&gt; A");
    expect(m.html).not.toContain("<Văn>");
  });

  it("giữ chỗ: có hạn giờ Việt Nam, nút thanh toán, không có số vé", () => {
    const m = renderOrderEmail("hold", order, "https://ticket.example/ve-may-bay/don/TVNABC123?t=abc");
    expect(m.subject).toContain("TVNABC123");
    expect(m.text).toContain("12:00");
    expect(m.html).toContain("Xem đơn và thanh toán");
    expect(m.text).toContain("HAN → 09:10 SGN");
    expect(m.text).not.toContain("7382100000001");
  });

  it("vé điện tử: có số vé và mã đặt chỗ trong tiêu đề", () => {
    const m = renderOrderEmail("issued", order, null);
    expect(m.subject).toContain("XYZ789");
    expect(m.text).toContain("7382100000001");
    expect(m.html).not.toContain("<a ");
  });
});

describe("Resend", () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  it("chưa có khóa thì không gửi (chỉ ghi log)", () => {
    delete process.env.RESEND_API_KEY;
    expect(resendMailer()).toBeNull();
  });

  it("gửi đúng định dạng, kèm khóa chống trùng", async () => {
    process.env.RESEND_API_KEY = "re_test";
    process.env.EMAIL_FROM = "Ticket <ve@example.com>";
    let seen: { url: string; init: RequestInit } | null = null;
    const fake = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return new Response(JSON.stringify({ id: "em_1" }), { status: 200 });
    }) as unknown as typeof fetch;
    const id = await resendMailer(fake)!({ to: "k@example.com", subject: "S", html: "<p>h</p>", text: "h", idempotencyKey: "abc-0" });
    expect(id).toBe("em_1");
    expect(seen!.url).toBe("https://api.resend.com/emails");
    const headers = seen!.init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer re_test");
    expect(headers["idempotency-key"]).toBe("abc-0");
    expect(JSON.parse(String(seen!.init.body))).toMatchObject({ from: "Ticket <ve@example.com>", to: ["k@example.com"] });
  });

  it("lỗi HTTP thì ném lỗi để worker thử lại", async () => {
    process.env.RESEND_API_KEY = "re_test";
    process.env.EMAIL_FROM = "ve@example.com";
    const fake = (async () => new Response(JSON.stringify({ message: "domain not verified" }), { status: 403 })) as unknown as typeof fetch;
    await expect(resendMailer(fake)!({ to: "a@b.c", subject: "", html: "", text: "", idempotencyKey: "k" })).rejects.toThrow(/403.*domain/);
  });
});

describe("đầu/chân email, mặt vé, làm thủ tục", () => {
  const withCarrier = { ...order, itinerary: { journeys: [{ ...(order.itinerary as { journeys: object[] }).journeys[0], carriers: ["VJ"] }] } };

  it("chân mặc định khi chưa cài; đầu/chân tùy chỉnh được thoát HTML, giữ xuống dòng", () => {
    expect(renderOrderEmail("paid", order, null).text).toContain("Email tự động từ ticketvietnam.");
    const m = renderOrderEmail("paid", order, null, { layout: { header: "VÉ <RẺ>", footer: "Hotline 1900\nHà Nội\n\nGiờ 8–22h" } });
    expect(m.html).toContain("VÉ &lt;RẺ&gt;");
    expect(m.html).toContain("Hotline 1900<br>Hà Nội");
    expect(m.text).toMatch(/^VÉ <RẺ>/);
    expect(m.text).not.toContain("Email tự động");
  });

  it("email vé điện tử có nút in vé và link làm thủ tục của hãng", () => {
    const m = renderOrderEmail("issued", withCarrier as OrderForEmail, "https://x/don", { eticketLink: "https://x/mat-ve" });
    expect(m.html).toContain("Xem và in vé điện tử");
    expect(m.text).toContain("https://x/mat-ve");
    expect(m.text).toContain("Vietjet Air: https://www.vietjetair.com/");
    expect(renderOrderEmail("hold", withCarrier as OrderForEmail, null, { eticketLink: "https://x/mat-ve" }).text).not.toContain("mat-ve");
  });

  it("hãng không có link thủ tục thì hướng dẫn chung, không lặp hãng", () => {
    const j = { from: "SGN", to: "BKK", departAt: "2027-01-01T08:00:00", arriveAt: "2027-01-01T09:30:00", flightNumbers: ["TG1"] };
    const lines = checkinLines({ itinerary: { journeys: [{ ...j, carriers: ["TG"] }, { ...j, carriers: ["TG"] }] } });
    expect(lines).toEqual(["Thai Airways: làm thủ tục trên website hoặc ứng dụng của hãng"]);
  });
});
