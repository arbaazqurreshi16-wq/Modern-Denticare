import { expect, test } from "@playwright/test";

// The chat and booking endpoints are faked: nothing is saved or sent.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/chat", (route) => route.fulfill({ json: { reply: "Use the card.", links: [], mode: "basic", booking: { service: "dentures" } } }));
});

async function openCard(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Ask AYAN/ }).click();
  await page.getByLabel("Message AYAN").fill("book");
  await page.getByRole("button", { name: "Send message" }).click();
  const card = page.getByRole("form", { name: "Appointment request" });
  await expect(card.getByLabel("Treatment")).toHaveValue("dentures");
  return card;
}

const nextOpenDay = () => {
  const d = new Date(Date.now() + 3 * 86_400_000);
  if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

async function fill(card: import("@playwright/test").Locator) {
  await card.getByLabel("Patient name").fill("Asha Patel");
  await card.getByLabel("Mobile number").fill("9825475586");
  await card.getByLabel("Preferred date").fill(nextOpenDay());
  await card.getByLabel("Time of day").selectOption("morning");
}

test("sends a request only after consent, and never says it is booked", async ({ page }) => {
  const sent: unknown[] = [];
  await page.route("**/api/bookings", (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ status: 201, json: { ok: true } }); });
  const card = await openCard(page);
  await fill(card);
  await card.getByRole("button", { name: "Send request" }).click();
  await expect(card.getByRole("alert")).toContainText("tick the box");
  expect(sent).toHaveLength(0);
  await card.getByRole("checkbox").check();
  await card.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("It is not booked until the clinic")).toBeVisible();
  expect(sent[0]).toMatchObject({ name: "Asha Patel", service: "dentures", consent: true });
  await page.getByRole("button", { name: "Close chat" }).click();
  await page.getByRole("button", { name: /Ask AYAN/ }).click();
  await expect(page.getByText("It is not booked until the clinic")).toBeVisible();
});

test("offers WhatsApp and a call when saving fails", async ({ page }) => {
  await page.route("**/api/bookings", (route) => route.fulfill({ status: 503, json: { error: "We could not save your request just now." } }));
  const card = await openCard(page);
  await fill(card);
  await card.getByRole("checkbox").check();
  await card.getByRole("button", { name: "Send request" }).click();
  await expect(card.getByRole("link", { name: "Send on WhatsApp" })).toBeVisible();
  await expect(card.getByRole("link", { name: /Call/ })).toBeVisible();
});
