import { expect, test } from "@playwright/test";

// Project "supabase-missing": built WITHOUT NEXT_PUBLIC_SUPABASE_* values.
test.describe("without Supabase", () => {
  test("login explains that accounts are switched off instead of showing a broken form", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText("Accounts are not switched on yet")).toBeVisible();
    await expect(page.getByLabel("Password")).toHaveCount(0);
  });

  test("the header hides login and sign-up links", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Log in" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Sign up" })).toHaveCount(0);
  });

  test("reviews page still renders and shows the notice in the form area", async ({ page }) => {
    await page.goto("/reviews");
    await expect(page.getByRole("heading", { level: 1, name: "Patient reviews" })).toBeVisible();
    await expect(page.getByText("Accounts are not switched on yet")).toBeVisible();
  });

  test("AYAN still answers without Supabase or an AI key", async ({ page }) => {
    await page.goto("/");
    await page.locator('button[aria-haspopup="dialog"]').click();
    await page.getByLabel("Message AYAN").fill("Tell me about dental implants");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("log")).toContainText(/implant/i);
    await expect(page.getByRole("button", { name: "Helpful answer" })).toHaveCount(0); // no analytics id without a database
  });
});
