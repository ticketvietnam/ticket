import { expect, test } from "@playwright/test";
import { daysFromNow, E2E_ADMIN } from "./fixtures";
import { longDate } from "../src/lib/flights/dates";

/**
 * Luồng chính trên dữ liệu mẫu: tìm → chọn → nhập khách → giữ chỗ → thanh toán thử →
 * tra cứu lại đơn → quản trị thấy đơn. Không gọi Tripota hay cổng thanh toán thật.
 */
test("khách đặt vé từ tìm chuyến tới thanh toán, quản trị thấy đơn", async ({ page }) => {
  const email = `khach-${Date.now()}@vidu.vn`;

  // 1. Tìm chuyến bằng ô gợi ý sân bay.
  await page.goto("/ve-may-bay");
  const from = page.getByRole("combobox", { name: "Điểm đi" });
  await from.click();
  await from.fill("ha noi");
  await page.getByRole("option", { name: /Hà Nội/ }).first().click();
  const to = page.getByRole("combobox", { name: "Điểm đến" });
  await to.click();
  await to.fill("sai gon");
  await page.keyboard.press("Enter");
  await expect(from).toHaveValue("Hà Nội (HAN)");
  await expect(to).toHaveValue("TP. Hồ Chí Minh (SGN)");
  await page.getByRole("button", { name: /Ngày đi/ }).click();
  await page.getByRole("button", { name: longDate(daysFromNow(21)), exact: true }).click();
  await page.getByRole("button", { name: "Tìm chuyến bay" }).click();

  await expect(page).toHaveURL(/tu=HAN&den=SGN/);
  await expect(page.getByText(/lựa chọn/)).toBeVisible();
  await expect(page.getByText("Đang hiển thị dữ liệu mẫu")).toBeVisible();

  // Bộ lọc: chỉ bay thẳng không làm mất hết kết quả.
  await page.locator("label", { hasText: /^Bay thẳng$/ }).click();
  await expect(page.getByRole("checkbox", { name: "Chỉ bay thẳng" })).toBeChecked();
  await expect(page.getByRole("link", { name: "Chọn" }).first()).toBeVisible();

  // 2. Chọn chuyến rẻ nhất.
  await page.getByRole("link", { name: "Chọn" }).first().click();
  await expect(page).toHaveURL(/\/ve-may-bay\/dat-cho/);
  await expect(page.getByRole("heading", { name: "Thông tin hành khách" })).toBeVisible();

  // 3. Nhập người liên hệ, hành khách; phải tích đồng ý mới giữ chỗ được.
  await page.locator('input[name="c.name"]').fill("Nguyen Van An");
  await page.locator('input[name="c.phone"]').fill("0912345678");
  await page.locator('input[name="c.email"]').fill(email);
  await page.locator('input[name="p0.surname"]').fill("NGUYEN");
  await page.locator('input[name="p0.givenName"]').fill("VAN AN");
  await page.getByRole("button", { name: "Giữ chỗ" }).click();
  await expect(page).toHaveURL(/\/ve-may-bay\/dat-cho/);
  await page.locator('input[name="acceptTerms"]').check();
  await page.getByRole("button", { name: "Giữ chỗ" }).click();

  // 4. Trang đơn: đã giữ chỗ, có nút thanh toán thử.
  await expect(page).toHaveURL(/\/ve-may-bay\/don\/TVN\w+\?t=/, { timeout: 20_000 });
  const heading = await page.getByRole("heading", { level: 1 }).textContent();
  const code = heading!.replace("Đơn ", "").trim();
  expect(code).toMatch(/^TVN/);
  await page.getByRole("button", { name: /Cổng thanh toán thử/ }).click();

  // 5. Cổng thử: thanh toán thành công rồi quay lại trang đơn.
  await expect(page).toHaveURL(/thanh-toan-thu/);
  await page.getByRole("button", { name: "Thanh toán thành công" }).click();
  await expect(page).toHaveURL(new RegExp(`/ve-may-bay/don/${code}`));
  await expect(page.getByText("Đã nhận thanh toán")).toBeVisible();

  // 6. Khách tra cứu lại đơn bằng mã + email.
  await page.context().clearCookies();
  await page.goto("/tra-cuu-don");
  await page.locator('input[name="code"]').fill(code);
  await page.locator('input[name="email"]').fill(email);
  await page.getByRole("button", { name: "Tra cứu" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Đơn ${code}`);

  // 7. Quản trị đăng nhập, thấy đơn, nhật ký ghi lần đăng nhập.
  await page.goto("/quan-tri/dang-nhap");
  await page.locator('input[name="email"]').fill(E2E_ADMIN.email);
  await page.locator('input[name="password"]').fill(E2E_ADMIN.password);
  await page.locator("form button").click();
  await expect(page).toHaveURL(/\/quan-tri$/);
  await expect(page.getByRole("heading", { name: /Việc cần xử lý hôm nay/ })).toBeVisible();
  // Đơn e2e là dữ liệu mẫu: bật "gồm dữ liệu mẫu", tìm theo mã, mở trang chi tiết.
  await page.goto(`/quan-tri/don-hang?tatca=1&q=${code}`);
  await expect(page.getByText(/^1 đơn/)).toBeVisible();
  await page.getByRole("link", { name: code }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(code);
  await expect(page.getByRole("heading", { name: "Lịch sử" })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  // Xuất CSV đúng bộ lọc.
  const csv = await page.request.get(`/quan-tri/don-hang/xuat-csv?tatca=1&q=${code}`);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect(await csv.text()).toContain(code);
  // Bảng vé đã xuất mở được (đơn e2e chưa xuất vé vì không chạy worker).
  await page.goto("/quan-tri/ve-xuat?tatca=1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Vé đã xuất");
  // Mẫu email: có bản xem trước email vé điện tử.
  await page.goto("/quan-tri/mau-email");
  await expect(page.getByTitle("Xem trước email")).toBeVisible();
});

test("link tìm kiếm chia sẻ được và giữ cách sắp xếp", async ({ page }) => {
  await page.goto(`/ve-may-bay?tu=SGN&den=DAD&di=${daysFromNow(30)}&nl=2&sx=duration`);
  await expect(page.getByText(/lựa chọn/)).toBeVisible();
  await expect(page.getByRole("radio", { name: "Bay nhanh nhất" })).toBeChecked();
  await expect(page.getByRole("heading", { name: /Đà Nẵng \(DAD\)/ })).toContainText("2 khách");
  // Có kết quả thì form thu thành thanh tóm tắt; bấm Sửa mở lại form đã điền sẵn.
  await expect(page.getByRole("combobox", { name: "Điểm đi" })).toBeHidden();
  await page.getByRole("button", { name: "Sửa" }).click();
  await expect(page.getByRole("combobox", { name: "Điểm đi" })).toHaveValue("TP. Hồ Chí Minh (SGN)");
  await expect(page.getByRole("button", { name: /Hành khách/ })).toContainText("2 người lớn");
});

test.describe("ô tìm trên điện thoại", () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  test("chọn khứ hồi trên một lịch, chọn khách bằng nút, tìm xong thấy thanh tóm tắt", async ({ page }) => {
    await page.goto("/ve-may-bay");
    // Nút tìm nằm trong màn hình đầu, không phải cuộn.
    await expect(page.getByRole("button", { name: "Tìm chuyến bay" })).toBeInViewport();

    const from = page.getByRole("combobox", { name: "Điểm đi" });
    await from.click();
    await from.fill("hcm");
    await page.getByRole("option", { name: /TP. Hồ Chí Minh/ }).click();
    const to = page.getByRole("combobox", { name: "Điểm đến" });
    await to.click();
    await to.fill("phu quoc");
    await page.getByRole("option", { name: /Phú Quốc/ }).click();

    await page.getByText("Khứ hồi").click();
    await page.getByRole("button", { name: /Ngày đi/ }).click();
    const depart = daysFromNow(5);
    const back = daysFromNow(9);
    await page.getByRole("button", { name: longDate(depart), exact: true }).click();
    // Chọn ngày đi xong, lịch chuyển sang chọn ngày về.
    await expect(page.getByRole("dialog", { name: "Chọn ngày về" })).toBeVisible();
    await page.getByRole("button", { name: longDate(back), exact: true }).click();
    await expect(page.getByRole("dialog")).toBeHidden();

    await page.getByRole("button", { name: /Hành khách/ }).click();
    await page.getByRole("button", { name: "Thêm người lớn" }).click();
    await page.getByRole("button", { name: "Thêm em bé" }).click();
    await page.getByRole("button", { name: "Thêm em bé" }).click();
    // Em bé tối đa bằng số người lớn.
    await expect(page.getByRole("button", { name: "Thêm em bé" })).toBeDisabled();
    await page.getByRole("dialog").getByRole("button", { name: "Xong" }).first().click();
    await expect(page.getByRole("button", { name: /Hành khách/ })).toContainText("2 người lớn, 2 em bé");

    await page.getByRole("button", { name: "Tìm chuyến bay" }).click();
    await expect(page).toHaveURL(new RegExp(`tu=SGN&den=PQC&di=${depart}&ve=${back}&nl=2&eb=2`));
    await expect(page.getByText(/lựa chọn/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Sửa" })).toBeInViewport();
    await expect(page.getByText(/· 4 khách$/).first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow).toBe(false);

    // Dải ngày: chọn ngày kế tiếp, giữ nguyên số đêm ở lại.
    await page.getByRole("navigation", { name: "Đổi ngày đi" }).getByRole("button").last().click();
    await expect(page).toHaveURL(new RegExp(`di=${daysFromNow(8)}&ve=${daysFromNow(12)}`));
    await expect(page.getByText(/lựa chọn/)).toBeVisible();

    // Lọc trên điện thoại: bảng trượt, lọc theo hãng.
    await page.getByRole("button", { name: /^Lọc/ }).click();
    const sheet = page.getByRole("dialog", { name: "Lọc chuyến bay" });
    await sheet.getByRole("checkbox").first().check();
    await sheet.getByRole("button", { name: /^Xem \d+ chuyến$/ }).click();
    await expect(page.getByRole("button", { name: "Lọc (1) ▾" })).toBeVisible();
    await expect(page.getByText(/lựa chọn khớp bộ lọc/)).toBeVisible();
  });
});

test("tìm từ trang chủ chuyển sang trang kết quả", async ({ page }) => {
  await page.goto("/");
  const from = page.getByRole("combobox", { name: "Điểm đi" });
  await from.click();
  await from.fill("da nang");
  await page.getByRole("option", { name: /Đà Nẵng/ }).first().click();
  const to = page.getByRole("combobox", { name: "Điểm đến" });
  await to.click();
  await to.fill("han");
  await page.getByRole("option", { name: /Hà Nội/ }).first().click();
  await page.getByRole("button", { name: /Ngày đi/ }).click();
  await page.getByRole("button", { name: longDate(daysFromNow(14)), exact: true }).click();
  await page.getByRole("button", { name: "Tìm chuyến bay" }).click();
  await expect(page).toHaveURL(new RegExp(`/ve-may-bay\\?tu=DAD&den=HAN&di=${daysFromNow(14)}`));
  await expect(page.getByText(/lựa chọn/)).toBeVisible();
});

test("trang chủ có câu hỏi thường gặp và dữ liệu FAQPage", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Giữ chỗ trước là gì?").click();
  await expect(page.getByText(/giữ chỗ với hãng bay trong thời hạn/)).toBeVisible();
  const ld = await page.locator('script[type="application/ld+json"]').textContent();
  expect(JSON.parse(ld ?? "{}")["@type"]).toBe("FAQPage");
});

test("trang chặng bay điền sẵn tuyến, tìm chuyển sang trang kết quả", async ({ page }) => {
  await page.goto("/ve-may-bay/ha-noi-di-da-nang");
  await expect(page).toHaveTitle(/Vé máy bay Hà Nội đi Đà Nẵng/);
  // Bản build e2e có SITE_URL khác cổng chạy nên có thể thấy 2 thẻ; mọi thẻ đều phải trỏ về chính trang chặng.
  const canonicals = await page.locator('link[rel="canonical"]').evaluateAll((els) => els.map((e) => e.getAttribute("href")));
  expect(canonicals.length).toBeGreaterThan(0);
  for (const c of canonicals) expect(c).toMatch(/\/ve-may-bay\/ha-noi-di-da-nang$/);
  const types = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((els) => els.flatMap((e) => JSON.parse(e.textContent ?? "[]")).map((x: { "@type": string }) => x["@type"]));
  expect(types).toEqual(expect.arrayContaining(["BreadcrumbList", "FAQPage"]));
  await expect(page.getByRole("link", { name: "vé máy bay Đà Nẵng đi Hà Nội" })).toBeVisible();

  await page.getByRole("button", { name: /Ngày đi/ }).click();
  await page.getByRole("button", { name: longDate(daysFromNow(10)), exact: true }).click();
  await page.getByRole("button", { name: "Tìm chuyến bay" }).click();
  await expect(page).toHaveURL(new RegExp(`/ve-may-bay\\?tu=HAN&den=DAD&di=${daysFromNow(10)}`));
  await expect(page.getByText(/lựa chọn/)).toBeVisible();
});

test("trang vé máy bay liên kết tới các chặng", async ({ page }) => {
  await page.goto("/ve-may-bay");
  await page.getByRole("link", { name: "Hà Nội đi Phú Quốc" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Vé máy bay Hà Nội đi Phú Quốc");
});
