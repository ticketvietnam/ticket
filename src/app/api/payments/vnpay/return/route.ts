import { connection } from "next/server";
import { appUrl } from "@/lib/payments";
import { vnpayConfig, vnpaySucceeded, vnpayVerify } from "@/lib/payments/vnpay";

/** Trình duyệt quay về từ VNPay. Chỉ hiển thị kết quả; ghi nhận tiền là việc của IPN. */
export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const code = url.searchParams.get("o") ?? "";
  const token = url.searchParams.get("t") ?? "";
  const vnp = Object.fromEntries([...url.searchParams].filter(([k]) => k.startsWith("vnp_")));
  const cfg = vnpayConfig();
  const ok = cfg ? vnpayVerify(vnp, cfg.hashSecret) : false;
  const pay = !ok ? "invalid" : vnpaySucceeded(vnp) ? "success" : "failed";
  return Response.redirect(new URL(`/ve-may-bay/don/${encodeURIComponent(code)}?t=${encodeURIComponent(token)}&pay=${pay}`, appUrl()), 303);
}
