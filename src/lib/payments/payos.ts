import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * payOS (VietQR). Theo payos.vn/docs/api và payos.vn/docs/tich-hop-webhook/kiem-tra-du-lieu-voi-signature:
 * chữ ký HMAC-SHA256 bằng checksum key trên chuỗi key=value sắp theo alphabet, nối bằng "&".
 */
export const PAYOS_API = "https://api-merchant.payos.vn";

export type PayosConfig = { clientId: string; apiKey: string; checksumKey: string };

export function payosConfig(): PayosConfig | null {
  const e = process.env;
  if (!e.PAYOS_CLIENT_ID || !e.PAYOS_API_KEY || !e.PAYOS_CHECKSUM_KEY) return null;
  return { clientId: e.PAYOS_CLIENT_ID, apiKey: e.PAYOS_API_KEY, checksumKey: e.PAYOS_CHECKSUM_KEY };
}

function hmac(data: string, key: string): string {
  return createHmac("sha256", key).update(data, "utf8").digest("hex");
}

function value(v: unknown): string {
  if (v === null || v === undefined || v === "null" || v === "undefined") return "";
  if (Array.isArray(v)) return JSON.stringify(v.map((x) => (x && typeof x === "object" ? sortKeys(x) : x)));
  if (typeof v === "object") return JSON.stringify(sortKeys(v as Record<string, unknown>));
  return String(v);
}

function sortKeys(o: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
}

/** Chuỗi ký của object dữ liệu (webhook). */
export function payosDataString(data: Record<string, unknown>): string {
  return Object.keys(data)
    .sort()
    .map((k) => `${k}=${value(data[k])}`)
    .join("&");
}

export function payosVerify(data: Record<string, unknown>, signature: string, key: string): boolean {
  const expected = hmac(payosDataString(data), key);
  const given = (signature ?? "").toLowerCase();
  return given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** Chữ ký khi tạo link: amount, cancelUrl, description, orderCode, returnUrl. */
export function payosCreateSignature(
  p: { amount: number; cancelUrl: string; description: string; orderCode: number; returnUrl: string },
  key: string,
): string {
  const s = `amount=${p.amount}&cancelUrl=${p.cancelUrl}&description=${p.description}&orderCode=${p.orderCode}&returnUrl=${p.returnUrl}`;
  return hmac(s, key);
}

export async function payosCreateLink(
  cfg: PayosConfig,
  p: { orderCode: number; amount: number; description: string; returnUrl: string; cancelUrl: string; expiredAt: Date; buyerName?: string; buyerEmail?: string; buyerPhone?: string },
  fetchFn: typeof fetch = fetch,
): Promise<{ checkoutUrl: string; paymentLinkId: string }> {
  // Mô tả tối đa 9 ký tự với tài khoản ngân hàng không liên kết qua payOS.
  const description = p.description.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 9);
  const body = {
    orderCode: p.orderCode,
    amount: Math.round(p.amount),
    description,
    returnUrl: p.returnUrl,
    cancelUrl: p.cancelUrl,
    expiredAt: Math.floor(p.expiredAt.getTime() / 1000),
    buyerName: p.buyerName,
    buyerEmail: p.buyerEmail,
    buyerPhone: p.buyerPhone,
    signature: payosCreateSignature({ ...p, amount: Math.round(p.amount), description }, cfg.checksumKey),
  };
  const res = await fetchFn(`${PAYOS_API}/v2/payment-requests`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-client-id": cfg.clientId, "x-api-key": cfg.apiKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json().catch(() => null)) as {
    code?: string;
    desc?: string;
    data?: { checkoutUrl?: string; paymentLinkId?: string };
  } | null;
  if (!res.ok || data?.code !== "00" || !data.data?.checkoutUrl) {
    throw new Error(`payOS: ${data?.desc ?? `HTTP ${res.status}`}`);
  }
  return { checkoutUrl: data.data.checkoutUrl, paymentLinkId: data.data.paymentLinkId ?? "" };
}
