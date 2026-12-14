import { describe, expect, it } from "vitest";
import { judgeHeartbeat, scrubError, scrubPath, WORKER_STALE_MS } from "@/lib/ops/health";

describe("nhịp tim worker", () => {
  const now = new Date("2026-12-14T10:00:00Z");
  it("chưa có nhịp tim là lỗi", () => {
    expect(judgeHeartbeat(null, now)).toEqual({ ok: false, lastBeat: null, ageSec: null });
    expect(judgeHeartbeat("rác", now).ok).toBe(false);
  });
  it("trong 15 phút là ổn, quá thì lỗi", () => {
    expect(judgeHeartbeat(new Date(now.getTime() - 5 * 60_000).toISOString(), now)).toMatchObject({ ok: true, ageSec: 300 });
    expect(judgeHeartbeat(new Date(now.getTime() - WORKER_STALE_MS - 1000).toISOString(), now).ok).toBe(false);
  });
});

describe("che dữ liệu trong cảnh báo lỗi", () => {
  it("che email, token và cắt ngắn", () => {
    const out = scrubError("Lỗi cho khach@example.com với token abcdefghijklmnopqrstuvwxyz0123456789\n dòng 2");
    expect(out).not.toContain("khach@example.com");
    expect(out).not.toContain("abcdefghijklmnopqrstuvwxyz");
    expect(out).toContain("<email>");
    expect(out).not.toContain("\n");
    expect(scrubError("x".repeat(1000)).length).toBeLessThanOrEqual(300);
  });
  it("bỏ query string khỏi đường dẫn", () => {
    expect(scrubPath("/ve-may-bay/don/abc?t=secret")).toBe("/ve-may-bay/don/abc");
  });
});
