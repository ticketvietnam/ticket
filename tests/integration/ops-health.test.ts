import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { recordHeartbeat, reportServerError, workerState } from "@/lib/ops/health";
import { GET } from "@/app/api/health/route";

describe("giám sát", () => {
  it("health thường 200 kể cả khi worker chưa chạy; ?worker=1 thì 503", async () => {
    expect((await GET(new Request("http://x/api/health"))).status).toBe(200);
    const strict = await GET(new Request("http://x/api/health?worker=1"));
    expect(strict.status).toBe(503);
    await recordHeartbeat();
    expect((await workerState()).ok).toBe(true);
    expect((await GET(new Request("http://x/api/health?worker=1"))).status).toBe(200);
  });

  it("lỗi máy chủ xếp cảnh báo, cùng lỗi trong một giờ chỉ một lần", async () => {
    const now = new Date("2026-12-14T10:05:00Z");
    const err = Object.assign(new Error("boom cho a@b.vn"), { digest: "123" });
    const req = { path: "/ve-may-bay/don/x?t=secret", method: "GET" };
    const ctx = { routePath: "/ve-may-bay/don/[id]", routeType: "render" };
    await reportServerError(err, req, ctx, now);
    await reportServerError(err, req, ctx, new Date("2026-12-14T10:40:00Z"));
    const alerts = await db().alert.findMany();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].message).not.toContain("secret");
    expect(alerts[0].message).not.toContain("a@b.vn");
    await reportServerError(err, req, ctx, new Date("2026-12-14T11:01:00Z"));
    expect(await db().alert.count()).toBe(2);
  });
});
