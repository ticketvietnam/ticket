import { expect, test, type Page } from "@playwright/test";

/**
 * Ngân sách tốc độ cho các trang khách vào đầu tiên, đo trên điện thoại giả lập
 * (CPU chậm 4 lần, mạng 4G chậm: 150 ms RTT, ~1,6 Mbps như Lighthouse mobile).
 * Vượt ngân sách thì CI đỏ: xem lại thư viện mới thêm hoặc phần chuyển sang client.
 */
const BUDGET = {
  /** Tổng JavaScript tải về (đã nén), KB. */
  jsKb: 230,
  /** Largest Contentful Paint, ms. */
  lcpMs: 2500,
  /** Cumulative Layout Shift. */
  cls: 0.1,
};

const PAGES = ["/", "/ve-may-bay", "/ve-may-bay/ha-noi-di-tp-ho-chi-minh"];

async function throttle(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
}

for (const path of PAGES) {
  test(`${path} trong ngân sách tốc độ`, async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __lcp: number; __cls: number };
      w.__lcp = 0;
      w.__cls = 0;
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) w.__lcp = e.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((l) => {
        for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[])
          if (!e.hadRecentInput) w.__cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await throttle(page);
    await page.goto(path, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);

    const m = await page.evaluate(() => {
      const w = window as unknown as { __lcp: number; __cls: number };
      const js = (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
        .filter((r) => r.initiatorType === "script" || r.name.endsWith(".js"))
        .reduce((s, r) => s + (r.encodedBodySize || r.transferSize), 0);
      return { lcp: Math.round(w.__lcp), cls: Number(w.__cls.toFixed(3)), jsKb: Math.round(js / 1024) };
    });
    console.log(`[perf] ${path} JS ${m.jsKb} KB · LCP ${m.lcp} ms · CLS ${m.cls}`);
    test.info().annotations.push({ type: "perf", description: JSON.stringify(m) });

    expect.soft(m.jsKb, "JavaScript (KB nén)").toBeLessThanOrEqual(BUDGET.jsKb);
    expect.soft(m.lcp, "LCP (ms)").toBeLessThanOrEqual(BUDGET.lcpMs);
    expect.soft(m.cls, "CLS").toBeLessThanOrEqual(BUDGET.cls);
  });
}
