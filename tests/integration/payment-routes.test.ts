import { afterEach, describe, expect, it, vi } from "vitest";
import { createPayment } from "@/lib/booking/orders";
import { db } from "@/lib/db";
import { vnpaySign } from "@/lib/payments/vnpay";
import { payosDataString } from "@/lib/payments/payos";
import { createHmac } from "node:crypto";
import { heldOrder } from "./helpers";

afterEach(() => vi.unstubAllEnvs());

function vnpayIpnUrl(params: Record<string, string>, secret: string) {
  const sig = vnpaySign(params, secret);
  const q = new URLSearchParams({ ...params, vnp_SecureHash: sig });
  return `http://localhost/api/payments/vnpay/ipn?${q}`;
}

describe("IPN VNPay", () => {
  it("ghi nhận đúng một lần, sai chữ ký bị từ chối", async () => {
    vi.stubEnv("VNPAY_TMN_CODE", "TEST");
    vi.stubEnv("VNPAY_HASH_SECRET", "secret-test");
    const { GET } = await import("@/app/api/payments/vnpay/ipn/route");
    const order = await heldOrder();
    const p = await createPayment(order.id, "vnpay");
    const params = {
      vnp_TmnCode: "TEST",
      vnp_TxnRef: String(p.seq),
      vnp_Amount: String(p.amount * 100),
      vnp_ResponseCode: "00",
      vnp_TransactionStatus: "00",
      vnp_TransactionNo: "14000001",
    };

    const bad = await GET(new Request(vnpayIpnUrl(params, "sai-khoa")));
    expect((await bad.json()).RspCode).toBe("97");

    expect((await (await GET(new Request(vnpayIpnUrl(params, "secret-test")))).json()).RspCode).toBe("00");
    expect((await (await GET(new Request(vnpayIpnUrl(params, "secret-test")))).json()).RspCode).toBe("02");

    const wrong = { ...params, vnp_Amount: String((p.amount + 1) * 100) };
    expect((await (await GET(new Request(vnpayIpnUrl(wrong, "secret-test")))).json()).RspCode).toBe("02");

    const o = await db().flightOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(o.status).toBe("PAID");
  });
});

describe("webhook payOS", () => {
  it("chữ ký đúng thì ghi nhận, sai thì 400", async () => {
    vi.stubEnv("PAYOS_CLIENT_ID", "c");
    vi.stubEnv("PAYOS_API_KEY", "k");
    vi.stubEnv("PAYOS_CHECKSUM_KEY", "checksum-test");
    const { POST } = await import("@/app/api/payments/payos/webhook/route");
    const order = await heldOrder();
    const p = await createPayment(order.id, "payos");
    const data = { orderCode: p.seq, amount: p.amount, code: "00", desc: "success", reference: "FT123", description: order.code };
    const signature = createHmac("sha256", "checksum-test").update(payosDataString(data)).digest("hex");
    const call = (sig: string) =>
      POST(new Request("http://localhost/api/payments/payos/webhook", { method: "POST", body: JSON.stringify({ code: "00", success: true, data, signature: sig }) }));

    expect((await call("00".repeat(32))).status).toBe(400);
    expect((await call(signature)).status).toBe(200);
    const o = await db().flightOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(o.status).toBe("PAID");
  });
});
