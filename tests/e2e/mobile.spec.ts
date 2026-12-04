import { expect, test } from "@playwright/test";

test("home page has no horizontal scroll on a phone and shows the action bar", async ({ page }) => {
  await page.goto("/");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.getByRole("link", { name: /call/i }).first()).toBeVisible();
});
