import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

// Project "supabase-configured". Everything is faked and every patient is invented.
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://dummy-project.supabase.co";
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const me = "11111111-1111-4111-8111-111111111111";
const id = "55555555-5555-4555-8555-555555555555";
const branch = "Modern Denticare, Rajpardi";
const month = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()).slice(0, 7);
const patient = { id: "44444444-4444-4444-8444-444444444444", patient_code: "MD-2026-0001", full_name: "Test Patient", phone: "9000000000", clinic_branch: branch };
const invoice = {
  id, invoice_number: "INV-2026-0001", patient_id: null, patient_name: "Test Patient", patient_phone: "9000000000", clinic_branch: branch,
  line_items: [{ description: "Root canal", tooth_number: "36", qty: 1, unit_price: 4000, discount: 500 }],
  subtotal: 4000, discount_total: 500, tax_rate: 0, tax_amount: 0, total_amount: 3500, amount_paid: 1000, balance_due: 2500,
  payment_status: "partial", payment_method: "upi", gstin: "", issued_date: `${month}-01`, notes: "", void_reason: "", created_by: "someone", created_at: `${month}-01T10:00:00Z`,
};
const payment = { id: "p1", invoice_id: id, amount: 1000, payment_method: "upi", paid_on: `${month}-01`, note: "", recorded_by_name: "Dr. Test", created_at: `${month}-01T10:00:00Z` };
const entry = { id: "e1", entry_type: "expense", category: "dental_consumables", clinic_branch: branch, title: "Gloves", vendor_or_source: "Supplier", reference_number: "", amount: 250, payment_method: "cash", entry_date: `${month}-01`, notes: "", created_at: `${month}-01T11:00:00Z` };

async function signIn(page: Page, fake: { approved?: boolean; admin?: boolean }) {
  const user = { id: me, aud: "authenticated", role: "authenticated", email: "doc@example.com", user_metadata: {}, app_metadata: {} };
  const session = { access_token: "fake", refresh_token: "fake", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user };
  await page.context().addCookies([{ name: `sb-${new URL(supabase).hostname.split(".")[0]}-auth-token`, value: encodeURIComponent(JSON.stringify(session)), url: "http://127.0.0.1:3100" }]);
  const calls: { url: string; method: string; body: string | null }[] = [];
  await page.route(`${supabase}/**`, (route) => {
    const request = route.request();
    const url = request.url();
    const method = request.method();
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    calls.push({ url, method, body: request.postData() });
    const json = (body: unknown) => route.fulfill({ json: body, headers: cors });
    if (url.includes("/rpc/is_admin")) return json(fake.admin === true);
    if (url.includes("/rpc/is_approved_doctor")) return json(fake.admin === true || fake.approved !== false);
    if (url.includes("/rpc/search_patients")) return json([patient]);
    if (url.includes("/rpc/search_invoices")) return json([invoice]);
    if (url.includes("/rpc/record_invoice_payment")) return json("paid");
    if (url.includes("/clinic_invoice_payments")) return json(url.includes("clinic_invoices") ? [{ ...payment, clinic_invoices: { invoice_number: invoice.invoice_number, clinic_branch: branch } }] : [payment]);
    if (url.includes("/clinic_invoices")) return json(method === "POST" ? { id } : invoice);
    if (url.includes("/clinic_ledger_entries")) return json(method === "GET" ? [entry] : [{ id: "e2" }]);
    return json([]);
  });
  return calls;
}

const sent = (calls: Awaited<ReturnType<typeof signIn>>, part: string, method = "POST") => JSON.parse(String(calls.find((c) => c.method === method && c.url.includes(part))?.body));

test.describe("billing and finance", () => {
  for (const path of ["/doctor/billing", `/doctor/billing/${id}`, "/doctor/finance"]) {
    test(`loads no money data for an unapproved visitor on ${path.replace(id, "an invoice")}`, async ({ page }) => {
      const calls = await signIn(page, { approved: false });
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Request Doctor Access" })).toBeVisible();
      expect(calls.filter((c) => /clinic_|search_invoices/.test(c.url))).toEqual([]);
    });
  }

  test("keeps finance for the admin", async ({ page }) => {
    const calls = await signIn(page, {});
    await page.goto("/doctor/finance");
    await expect(page.getByText("Only the clinic admin can see finances.")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Doctor workspace" }).getByRole("link", { name: "Finance" })).toHaveCount(0);
    expect(calls.filter((c) => /clinic_/.test(c.url))).toEqual([]);
  });

  test("builds an invoice from a patient record and sends no totals", async ({ page }) => {
    const calls = await signIn(page, {});
    await page.goto("/doctor/billing");
    await expect(page.getByRole("link", { name: /INV-2026-0001/ })).toBeVisible();
    await page.getByRole("button", { name: "New invoice" }).click();
    const form = page.getByRole("form", { name: "New invoice" });
    await form.getByLabel("Find a patient record (optional)").fill("Test");
    await form.getByRole("button", { name: "Find patient" }).click();
    await form.getByRole("button", { name: /Use Test Patient/ }).click();
    await expect(form.getByLabel("Patient phone (optional)")).toHaveValue("9000000000");
    await form.getByLabel("Treatment or item").fill("Filling");
    await form.getByLabel("Unit price (₹)").fill("800");
    await form.getByRole("button", { name: "Add line" }).click();
    const second = form.getByRole("group", { name: "Line 2" });
    await second.getByLabel("Treatment or item").fill("Cleaning");
    await second.getByLabel("Quantity").fill("2");
    await second.getByLabel("Unit price (₹)").fill("500");
    await second.getByLabel("Discount (₹)").fill("100");
    await expect(form.getByLabel("Bill totals")).toContainText("₹1,700.00");
    await expect(form.getByLabel("Tax rate (%)")).toBeDisabled();
    await form.getByLabel("Amount received now (₹, optional)").fill("700");
    await form.getByRole("button", { name: "Save invoice" }).click();
    await expect(page).toHaveURL(new RegExp(`/doctor/billing/${id}$`));
    const body = sent(calls, "/rest/v1/clinic_invoices");
    expect(body).toMatchObject({ patient_id: patient.id, patient_name: "Test Patient", tax_rate: 0 });
    expect(body.line_items).toHaveLength(2);
    for (const key of ["total_amount", "balance_due", "payment_status", "invoice_number"]) expect(body).not.toHaveProperty(key);
    expect(sent(calls, "record_invoice_payment")).toMatchObject({ p_amount: 700 });
  });

  test("marks an invoice paid, and prints only the receipt", async ({ page }) => {
    const calls = await signIn(page, {});
    await page.goto(`/doctor/billing/${id}`);
    const receipt = page.getByRole("article", { name: "Invoice INV-2026-0001" });
    await expect(receipt).toContainText("₹2,500.00");
    await expect(receipt).toContainText("Bill / receipt");
    await expect(page.getByRole("button", { name: "Record refund" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Void invoice" })).toHaveCount(0);
    await page.getByRole("button", { name: "Mark paid" }).click();
    await expect(page.getByLabel("Amount (₹)")).toHaveValue("2500.00");
    await page.getByRole("button", { name: "Save payment" }).click();
    await expect.poll(() => calls.some((c) => c.url.includes("record_invoice_payment"))).toBe(true);
    expect(sent(calls, "record_invoice_payment")).toMatchObject({ p_invoice: id, p_amount: 2500 });

    await page.emulateMedia({ media: "print" });
    await expect(receipt).toBeVisible();
    for (const hidden of [page.getByRole("banner").first(), page.getByRole("contentinfo"), page.getByRole("navigation", { name: "Doctor workspace" }), page.getByRole("button", { name: "Print or save as PDF" })]) await expect(hidden).toBeHidden();
    const pdf = await page.pdf({ format: "A4" });
    expect((pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(1);
  });

  test("shows the month, adds an expense and exports CSV", async ({ page }) => {
    const calls = await signIn(page, { admin: true });
    await page.goto("/doctor/finance");
    const cards = page.locator("dl").first();
    await expect(cards).toContainText("₹1,000.00");
    await expect(cards).toContainText("₹250.00");
    await expect(cards).toContainText("₹750.00");
    await expect(cards).toContainText("75.0%");
    const form = page.getByRole("form", { name: "Add ledger entry" });
    await form.getByLabel("Category").selectOption("rent_utilities");
    await form.getByLabel("Title").fill("Electricity");
    await form.getByLabel("Amount (₹)").fill("1,200");
    await form.getByRole("button", { name: "Add entry" }).click();
    await expect.poll(() => calls.some((c) => c.method === "POST" && c.url.includes("clinic_ledger_entries"))).toBe(true);
    expect(sent(calls, "clinic_ledger_entries")).toMatchObject({ entry_type: "expense", amount: 1200 });
    await expect(page.getByRole("button", { name: /^Delete entry/ })).toHaveCount(1);
    const waiting = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV (2)" }).click();
    const download = await waiting;
    expect(download.suggestedFilename()).toBe(`modern-denticare-ledger-${month}.csv`);
    const csv = readFileSync(await download.path(), "utf8");
    expect(csv).toContain("INV-2026-0001");
    expect(csv).not.toContain("Test Patient");
  });
});
