import { expect, test, type Page } from "@playwright/test";
import { daysFromNow, E2E_ADMIN } from "./fixtures";

const digits = (s: string | null) => Number((s ?? "").replace(/\D/g, ""));

async function cheapest(page: Page, url: string) {
  await page.goto(url);
  await expect(page.getByText(/lựa chọn/)).toBeVisible();
  // Sắp theo giá: thẻ đầu là rẻ nhất, giá mỗi người lớn khi đi 1 khách.
  return digits(await page.getByTestId("offer-price").first().textContent());
}

test("chủ thêm chính sách phí dịch vụ, giá khách thấy cộng đúng phí", async ({ page }) => {
  const url = `/ve-may-bay?tu=HAN&den=PQC&di=${daysFromNow(45)}`;
  const before = await cheapest(page, url);
  expect(before).toBeGreaterThan(0);

  await page.goto("/quan-tri/dang-nhap");
  await page.locator('input[name="email"]').fill(E2E_ADMIN.email);
  await page.locator('input[name="password"]').fill(E2E_ADMIN.password);
  await page.locator("form button").click();
  await expect(page).toHaveURL(/\/quan-tri$/);

  await page.goto("/quan-tri/phi-dich-vu");
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Thêm" }) });
  await form.locator('input[name="name"]').fill("E2E nội địa");
  await form.locator('select[name="scope"]').selectOption("DOMESTIC");
  await form.locator('input[name="adt"]').fill("77.000");
  await form.locator('input[name="chd"]').fill("50000");
  await form.getByRole("button", { name: "Thêm" }).click();
  await expect(page.getByText(/Đã thêm “E2E nội địa”/)).toBeVisible();
  await page.reload();
  await expect(page.locator("td", { hasText: "E2E nội địa" })).toBeVisible();

  expect(await cheapest(page, url)).toBe(before + 77_000);

  // Dọn để không ảnh hưởng test khác.
  await page.goto("/quan-tri/phi-dich-vu");
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Xóa" }).first().click();
  await expect(page.locator("td", { hasText: "E2E nội địa" })).toHaveCount(0);
});
