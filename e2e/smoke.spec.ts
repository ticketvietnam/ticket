import { expect, test } from "@playwright/test";

test.describe("trang công khai", () => {
  for (const [path, heading] of [
    ["/", /Đặt vé máy bay/],
    ["/ve-may-bay", /Vé máy bay/],
    ["/ve-may-bay/ha-noi-di-tp-ho-chi-minh", "Vé máy bay Hà Nội đi TP. Hồ Chí Minh"],
    ["/du-thuyen", /Du thuyền/],
    ["/tham-quan", /Vé tham quan/],
    ["/tra-cuu-don", /Tra cứu/],
    ["/dieu-khoan-su-dung", /Điều khoản/],
    ["/chinh-sach-bao-mat", /bảo mật/i],
  ] as const) {
    test(`${path} mở được, không tràn ngang`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      expect(overflow).toBe(false);
    });
  }

  test("trang không tồn tại trả 404 có lối ra", async ({ page }) => {
    const res = await page.goto("/khong-co-trang-nay");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("link", { name: "Tìm vé máy bay" })).toBeVisible();
  });

  test("chặng bay không có trong danh mục trả 404", async ({ page }) => {
    const res = await page.goto("/ve-may-bay/ha-noi-di-sao-hoa");
    expect(res?.status()).toBe(404);
  });

  test("tên miền tạm gửi noindex và header bảo mật", async ({ request }) => {
    const res = await request.get("/");
    expect(res.headers()["x-robots-tag"]).toContain("noindex");
    expect(res.headers()["x-frame-options"]).toBe("DENY");
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  });

  test("quản trị bắt đăng nhập", async ({ page }) => {
    await page.goto("/quan-tri");
    await expect(page).toHaveURL(/\/quan-tri\/dang-nhap/);
  });
});
