import { expect, test } from "@playwright/test";

test.describe("home page", () => {
  test("renders the clinic name, headline, call-to-action and no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await expect(page).toHaveTitle(/Modern Denticare/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: /book/i }).first()).toBeVisible();
    await expect(page.locator("main")).toContainText(/Rajpardi|dental/i);
    expect(errors).toEqual([]);
  });

  test("has structured data for search engines", async ({ page }) => {
    await page.goto("/");
    const json = await page.locator('script[type="application/ld+json"]').textContent();
    expect(JSON.parse(json!)["@graph"][0]["@type"]).toBe("Dentist");
  });

  test("shows the patient feedback section with a link to reviews", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Patient feedback" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Read all reviews" })).toBeVisible();
  });
});

test.describe("navigation", () => {
  test("footer links reach /privacy", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: "Privacy" }).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByRole("heading", { level: 1, name: "Privacy notice" })).toBeVisible();
    await expect(page.getByText("AYAN chats")).toBeVisible();
  });

  test("'Read all reviews' reaches /reviews with an empty-state message", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Read all reviews" }).click();
    await expect(page).toHaveURL(/\/reviews$/);
    await expect(page.getByRole("heading", { level: 1, name: "Patient reviews" })).toBeVisible();
    await expect(page.getByText("No reviews yet")).toBeVisible(); // dummy/absent database -> graceful empty list
  });

  test("unknown URLs show the branded 404 with a way home", async ({ page }) => {
    const response = await page.goto("/this-page-does-not-exist");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await page.getByRole("link", { name: "Go to the home page" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("service pages, sitemap and robots respond", async ({ request }) => {
    expect((await request.get("/services/root-canal-treatment")).status()).toBe(200);
    expect(await (await request.get("/sitemap.xml")).text()).toContain("/privacy");
    expect((await request.get("/robots.txt")).status()).toBe(200);
  });
});
