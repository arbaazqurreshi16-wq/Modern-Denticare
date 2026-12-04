import { expect, test, type Page } from "@playwright/test";

// The chat endpoint is ALWAYS mocked here, so CI never calls a real model.
const mockReply = { reply: "Mocked: a root canal removes the infected nerve tissue.", links: [{ label: "Read about root canal treatment", href: "/services/root-canal-treatment" }], mode: "ai", id: "123e4567-e89b-42d3-a456-426614174000" };

async function openChat(page: Page) {
  await page.goto("/");
  await page.locator('button[aria-haspopup="dialog"]').click();
  await expect(page.getByRole("dialog")).toBeVisible();
}
const ask = async (page: Page, text: string) => {
  await page.getByLabel("Message AYAN").fill(text);
  await page.getByRole("button", { name: "Send message" }).click();
};

test.describe("AYAN chat widget", () => {
  test("opens, greets, and closes with Escape", async ({ page }) => {
    await openChat(page);
    await expect(page.getByRole("log")).toContainText(/AYAN/);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("sends a question and shows the mocked answer with its link", async ({ page }) => {
    let payload: { messages: { role: string; content: string }[] } | undefined;
    await page.route("**/api/chat", async (route) => {
      payload = route.request().postDataJSON();
      await route.fulfill({ json: mockReply });
    });
    await openChat(page);
    await ask(page, "What is a root canal?");
    await expect(page.getByRole("log")).toContainText("Mocked: a root canal removes");
    await expect(page.getByRole("link", { name: "Read about root canal treatment" })).toBeVisible();
    expect(payload?.messages.at(-1)).toEqual({ role: "user", content: "What is a root canal?" });
  });

  test("thumbs up sends feedback once and thanks the visitor", async ({ page }) => {
    const feedback: unknown[] = [];
    await page.route("**/api/chat", (route) => route.fulfill({ json: mockReply }));
    await page.route("**/api/chat/feedback", async (route) => {
      feedback.push(route.request().postDataJSON());
      await route.fulfill({ json: { ok: true } });
    });
    await openChat(page);
    await ask(page, "root canal?");
    await page.getByRole("button", { name: "Helpful answer" }).click();
    await expect(page.getByText("Thanks for the feedback!")).toBeVisible();
    await expect(page.getByRole("button", { name: "Helpful answer" })).toBeDisabled();
    expect(feedback).toEqual([{ id: mockReply.id, value: "up" }]);
  });

  test("thumbs down works even if saving the rating fails", async ({ page }) => {
    await page.route("**/api/chat", (route) => route.fulfill({ json: mockReply }));
    await page.route("**/api/chat/feedback", (route) => route.abort("failed"));
    await openChat(page);
    await ask(page, "root canal?");
    await page.getByRole("button", { name: "Not helpful" }).click();
    await expect(page.getByText("Thanks for the feedback!")).toBeVisible();
  });

  test("shows a clear message on 429 rate limiting", async ({ page }) => {
    await page.route("**/api/chat", (route) => route.fulfill({ status: 429, headers: { "Retry-After": "30" }, json: { error: "You’re quick! Please wait a moment, or call the clinic.", code: "rate_limited", retryAfter: 30 } }));
    await openChat(page);
    await ask(page, "hello");
    await expect(page.getByRole("log")).toContainText("You’re quick!");
    await expect(page.getByLabel("Message AYAN")).toBeEnabled();
  });

  test("shows a friendly message on a server error", async ({ page }) => {
    await page.route("**/api/chat", (route) => route.fulfill({ status: 500, body: "<html>boom</html>" }));
    await openChat(page);
    await ask(page, "hello");
    await expect(page.getByRole("log")).toContainText("I couldn’t connect just now");
    await expect(page.getByRole("log")).not.toContainText("boom");
  });

  test("shows a friendly message when the network is down", async ({ page }) => {
    await page.route("**/api/chat", (route) => route.abort("internetdisconnected"));
    await openChat(page);
    await ask(page, "hello");
    await expect(page.getByRole("log")).toContainText(/couldn’t connect|offline/);
  });

  test("tooth tip and quiz work locally without calling the server", async ({ page }) => {
    let calls = 0;
    await page.route("**/api/chat", (route) => { calls++; return route.fulfill({ json: mockReply }); });
    await openChat(page);
    await page.getByRole("button", { name: "Tip", exact: true }).click();
    await expect(page.getByRole("log")).toContainText("💡");
    await page.getByRole("button", { name: "Tooth quiz" }).click();
    await expect(page.getByRole("log")).toContainText("Quiz time!");
    expect(calls).toBe(0);
  });
});
