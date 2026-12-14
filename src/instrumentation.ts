import type { Instrumentation } from "next";

/**
 * Báo lỗi máy chủ qua hàng cảnh báo (worker gửi Telegram mỗi 5 phút) thay cho Sentry.
 * Chỉ chạy ở Node runtime; lỗi khi ghi cảnh báo không được làm hỏng yêu cầu gốc.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.DATABASE_URL) return;
  try {
    const { reportServerError } = await import("@/lib/ops/health");
    await reportServerError(err, request, context);
  } catch (e) {
    console.error("[instrumentation] không ghi được cảnh báo", e);
  }
};
