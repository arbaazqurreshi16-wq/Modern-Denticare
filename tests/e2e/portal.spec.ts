import { expect, test, type Page } from "@playwright/test";

// Project "supabase-configured". The session and every Supabase response are faked: nothing real is contacted.
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://dummy-project.supabase.co";
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

interface Fake { admin?: boolean; approved?: boolean; access?: object[]; contacts?: object[]; items?: object[] }

async function signIn(page: Page, fake: Fake) {
  const user = { id: "11111111-1111-1111-1111-111111111111", aud: "authenticated", role: "authenticated", email: "doc@example.com", user_metadata: { full_name: "Dr. Test" }, app_metadata: {} };
  const session = { access_token: "fake", refresh_token: "fake", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user };
  await page.context().addCookies([{ name: `sb-${new URL(supabase).hostname.split(".")[0]}-auth-token`, value: encodeURIComponent(JSON.stringify(session)), url: "http://127.0.0.1:3100" }]);
  const calls: { url: string; method: string; body: unknown }[] = [];
  const access = [...(fake.access ?? [])];
  await page.route(`${supabase}/**`, (route) => {
    const request = route.request();
    const url = request.url();
    const method = request.method();
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    calls.push({ url, method, body: request.postData() ? request.postDataJSON() : null });
    const json = (body: unknown) => route.fulfill({ json: body, headers: cors });
    if (url.includes("/rpc/is_admin")) return json(fake.admin === true);
    if (url.includes("/rpc/is_approved_doctor")) return json(fake.admin === true || fake.approved === true);
    if (url.includes("/rpc/request_doctor_access")) { access.push({ status: "pending" }); return json("pending"); }
    if (url.includes("/rpc/claim_doctor_invite")) return json(false);
    if (url.includes("/rpc/admin_invite_doctor")) return json("abc123def456");
    if (url.includes("/rpc/")) return json(true);
    if (url.includes("/doctor_access")) return json(access);
    if (url.includes("/clinic_contacts")) return json(method === "GET" ? (fake.contacts ?? []) : [{ id: "new" }]);
    if (url.includes("/restock_items")) return json(method === "GET" ? (fake.items ?? []) : [{ id: "new" }]);
    return json({});
  });
  return calls;
}

const contacts = [
  { id: "1", category: "plumber", name: "Ramesh Plumbing", phone: "9825475586", alt_phone: "", location: "", notes: "", updated_at: "2030-01-01" },
  { id: "2", category: "lab", name: "City Dental Lab", phone: "221234", alt_phone: "", location: "Bharuch", notes: "", updated_at: "2030-01-01" },
];
const items = [{ id: "9", item_name: "Gloves", category: "Consumables", clinic_location: "Modern Denticare, Rajpardi", quantity_needed: 4, urgency: "urgent", status: "needed", notes: "", updated_by_name: "Dr. Test", updated_at: "2030-01-01" }];
const portalData = (calls: { url: string }[]) => calls.filter((c) => /clinic_contacts|restock_items/.test(c.url));

test.describe("doctor workspace", () => {
  test("asks a logged-out visitor to log in", async ({ page }) => {
    await page.goto("/doctor");
    await expect(page.locator("main").getByRole("link", { name: "Log in" })).toBeVisible();
    await expect(page.getByText("Contacts & Labs")).toHaveCount(0);
  });

  test("lets an unapproved visitor request access without loading portal data", async ({ page }) => {
    const calls = await signIn(page, {});
    await page.goto("/doctor");
    await expect(page.getByRole("heading", { name: "Request Doctor Access" })).toBeVisible();
    await page.getByLabel("Have an invite code?").fill("wrong");
    await page.getByRole("button", { name: "Use invite code" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText("not valid");
    await page.getByRole("button", { name: "Request access" }).click();
    await expect(page.getByRole("heading", { name: "Your request is pending" })).toBeVisible();
    expect(calls.find((c) => c.url.includes("request_doctor_access"))?.body).toEqual({ p_full_name: "Dr. Test" });
    expect(portalData(calls)).toEqual([]);
  });

  test("shows an approved doctor contacts and restocking, without admin controls", async ({ page }) => {
    const calls = await signIn(page, { approved: true, contacts, items });
    await page.goto("/doctor");
    await expect(page.getByRole("heading", { name: "City Dental Lab" })).toBeVisible();
    await page.getByRole("button", { name: "Plumbers", exact: true }).click();
    await expect(page.getByRole("heading", { name: "City Dental Lab" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add contact" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Edit|^Delete/ })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Clinic admin" })).toHaveCount(0);

    await page.getByRole("button", { name: "Restock Inventory" }).click();
    await page.getByRole("button", { name: "Mark Gloves as ordered" }).click();
    await page.getByLabel("Item name").fill("Cotton rolls");
    await page.getByLabel("Category").fill("Consumables");
    await page.getByRole("button", { name: "Add item" }).click();
    await expect(page.getByText("Added Cotton rolls.")).toBeVisible();
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ status: "ordered" });
    expect(calls.find((c) => c.method === "POST" && c.url.includes("restock_items"))?.body).toMatchObject({ item_name: "Cotton rolls", quantity_needed: 1 });
    await expect(page.getByRole("button", { name: "Delete Gloves" })).toHaveCount(0);
  });

  test("gives an admin the contact controls", async ({ page }) => {
    const calls = await signIn(page, { admin: true, contacts });
    await page.goto("/doctor");
    await page.getByRole("button", { name: "Add contact" }).click();
    const form = page.getByRole("form", { name: "Contact details" });
    await form.getByLabel("Category").selectOption("electrician");
    await form.getByLabel("Name").fill("Sparks");
    await form.getByLabel("Phone", { exact: true }).fill("98254 75586");
    await form.getByRole("button", { name: "Save contact" }).click();
    await expect(form).toHaveCount(0);
    expect(calls.find((c) => c.method === "POST" && c.url.includes("clinic_contacts"))?.body).toMatchObject({ category: "electrician", phone: "9825475586" });
    await expect(page.getByRole("button", { name: "Edit City Dental Lab" })).toBeVisible();
  });
});

test.describe("manage doctors", () => {
  test("shows nothing to a non-admin, even an approved doctor", async ({ page }) => {
    const calls = await signIn(page, { approved: true });
    await page.goto("/admin/doctors");
    await expect(page.getByText("This page is only for the clinic team.")).toBeVisible();
    expect(calls.filter((c) => c.url.includes("doctor_access"))).toEqual([]);
  });

  test("lets an admin approve a request and create an invite", async ({ page }) => {
    const calls = await signIn(page, { admin: true, access: [{ id: "a1", user_id: "u2", email: "new@example.com", full_name: "Dr. New", role_label: "", status: "pending", created_at: "2030-01-01", approved_at: null }] });
    await page.goto("/admin/doctors");
    await page.getByRole("button", { name: "Approve Dr. New" }).click();
    await expect.poll(() => calls.find((c) => c.url.includes("admin_set_doctor_access"))?.body).toEqual({ p_id: "a1", p_status: "approved", p_role_label: "" });
    const form = page.getByRole("form", { name: "Pre-approve a doctor" });
    await form.getByLabel("Email").fill("Invited@Example.com");
    await form.getByLabel("Doctor’s name").fill("Dr. Invited");
    await form.getByRole("button", { name: "Create invite code" }).click();
    await expect(page.getByText("abc123def456")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Clinic admin" }).getByRole("link", { name: "Approve reviews" })).toBeVisible();
  });
});
