import { expect, test } from "@playwright/test";

// Project "supabase-configured": built with (dummy) NEXT_PUBLIC_SUPABASE_* values.
test.describe("login page with Supabase configured", () => {
  test("shows the login form and links to sign up", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { level: 1, name: "Log in" })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
    await expect(page.getByText("Accounts are not switched on yet")).toHaveCount(0);
    await page.getByRole("link", { name: "Sign up" }).last().click();
    await expect(page).toHaveURL(/\/signup$/);
    await expect(page.getByLabel("Your name")).toBeVisible();
  });

  test("validates the password length before calling the server", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("a@example.com");
    await page.getByLabel("Password").fill("short");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.locator("form [role=alert]")).toContainText("at least 8 characters");
  });

  test("shows a friendly message when the sign-in service is unreachable", async ({ page }) => {
    await page.route("**/auth/v1/**", (route) => route.abort("connectionrefused"));
    await page.goto("/login");
    await page.getByLabel("Email").fill("a@example.com");
    await page.getByLabel("Password").fill("correct-horse-battery");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.locator("form [role=alert]")).toContainText(/could not reach|offline/i);
    await expect(page.getByRole("button", { name: "Log in" })).toBeEnabled();
  });

  test("visitors can send a review without an account", async ({ page }) => {
    let sent: unknown;
    await page.route("**/rest/v1/entries**", (route) => {
      sent = route.request().postDataJSON();
      return route.fulfill({ status: 201, body: "" });
    });
    await page.goto("/reviews");
    await page.getByLabel("Rating").selectOption("5");
    await page.getByLabel("Name to show").fill("Asha");
    await page.getByLabel("Your review").fill("The visit was explained clearly.");
    await page.getByRole("button", { name: "Send for approval" }).click();
    await expect(page.getByText("after the clinic approves it")).toBeVisible();
    expect(sent).toMatchObject({ user_id: null, display_name: "Asha", rating: 5 });
  });

  test("account pages are not indexed", async ({ page }) => {
    for (const path of ["/login", "/signup", "/account", "/admin/reviews", "/admin/analytics", "/admin/bookings", "/admin/doctors", "/doctor", "/doctor/cases", "/doctor/patients", "/doctor/billing", "/doctor/finance"]) {
      await page.goto(path);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    }
  });
});
