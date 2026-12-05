import { expect, test } from "@playwright/test";

for (const path of ["/", "/contact"]) {
  test(`${path} links to Google Maps directions and listing`, async ({ page }) => {
    await page.goto(path);
    for (const [name, href] of [[/^Get Directions/, /google\.com\/maps\/dir\/\?api=1&destination=/], [/^Open in Google Maps/, /google\.com\/maps\/search\/\?api=1&query=/]] as const) {
      const link = page.locator("main").getByRole("link", { name }).first();
      await expect(link).toHaveAttribute("href", href);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    for (const area of [page.locator("main"), page.getByRole("contentinfo")]) {
      const instagram = area.getByRole("link", { name: /^Instagram @modern_denticare/ }).first();
      await expect(instagram).toHaveAttribute("href", "https://www.instagram.com/modern_denticare/");
      await expect(instagram).toHaveAttribute("rel", "noopener noreferrer");
    }
    await expect(page.getByRole("contentinfo").getByRole("link", { name: /^Get Directions/ })).toHaveAttribute("href", /maps\/dir/);
  });
}
