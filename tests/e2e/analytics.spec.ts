import { expect, test, type Page } from "@playwright/test";

// Project "supabase-configured". The session and every Supabase response are faked: nothing real is contacted.
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://dummy-project.supabase.co";
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range" };

async function signIn(page: Page, { admin, rows = [] as object[] }: { admin: boolean; rows?: object[] }) {
  const user = { id: "11111111-1111-1111-1111-111111111111", aud: "authenticated", role: "authenticated", email: "clinic@example.com", user_metadata: {}, app_metadata: {} };
  const session = { access_token: "fake", refresh_token: "fake", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user };
  await page.context().addCookies([{ name: `sb-${new URL(supabase).hostname.split(".")[0]}-auth-token`, value: encodeURIComponent(JSON.stringify(session)), url: "http://127.0.0.1:3100" }]);
  const requests: string[] = [];
  await page.route(`${supabase}/**`, (route) => {
    const url = route.request().url();
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (url.includes("/rpc/is_admin")) return route.fulfill({ json: admin, headers: cors });
    if (url.includes("/ayan_analytics")) {
      requests.push(url);
      return route.fulfill({ json: rows, headers: { ...cors, "content-range": rows.length ? `0-${rows.length - 1}/${rows.length}` : "*/0" } });
    }
    return route.fulfill({ json: {}, headers: cors });
  });
  return requests;
}

const card = (page: Page, label: string) => page.locator("dt", { hasText: label }).locator("..");

test.describe("admin analytics", () => {
  test("shows figures to an admin and links from the account page", async ({ page }) => {
    await signIn(page, {
      admin: true,
      rows: [
        { mode: "ai", latency_ms: 800, topics: ["booking"], no_match: false, fallback: false, feedback: 1 },
        { mode: "basic", latency_ms: 200, topics: ["booking", "pricing"], no_match: false, fallback: true, feedback: null },
      ],
    });
    await page.goto("/account");
    await page.getByRole("link", { name: "Chat analytics" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Chat analytics" })).toBeVisible();
    await expect(card(page, "Chat events")).toContainText("2");
    await expect(card(page, "Average response time")).toContainText("500 ms");
    await expect(card(page, "95th percentile")).toContainText("800 ms");
    await expect(card(page, "Estimated cost")).toContainText(/approx\. US\$0\.000[34]/);
    await expect(page.getByRole("rowheader", { name: "Booking" })).toBeVisible();
  });

  test("shows No data when metrics are null or missing", async ({ page }) => {
    await signIn(page, { admin: true, rows: [{ latency_ms: null }] });
    await page.goto("/admin/analytics");
    for (const label of ["Average response time", "95th percentile", "Visitor ratings", "Estimated cost"]) {
      await expect(card(page, label)).toContainText("No data");
    }
  });

  test("shows nothing to a signed-in visitor who is not an admin", async ({ page }) => {
    const requests = await signIn(page, { admin: false });
    await page.goto("/admin/analytics");
    await expect(page.getByText("This page is only for the clinic team.")).toBeVisible();
    expect(requests).toEqual([]);
  });

  test("asks a logged-out visitor to log in", async ({ page }) => {
    await page.goto("/admin/analytics");
    await expect(page.locator("main").getByRole("link", { name: "Log in" })).toBeVisible();
  });
});
