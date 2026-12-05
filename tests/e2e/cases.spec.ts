import { expect, test, type Page } from "@playwright/test";

// Project "supabase-configured". The session, database and storage are faked: nothing real is contacted.
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://dummy-project.supabase.co";
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const me = "11111111-1111-4111-8111-111111111111";
const caseId = "22222222-2222-4222-8222-222222222222";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGMQSzWBIwbiOAAawwrxIflqbgAAAABJRU5ErkJggg==", "base64");

const record = (author_id: string) => ({ id: caseId, author_id, author_name: "Dr. Author", title: "Lower molar pain", patient_age_sex: "34 / Female", chief_complaint: "Pain on biting", clinical_notes: "", status: "open", created_at: "2030-01-01" });
const comments = [
  { id: "c1", case_id: caseId, author_id: me, author_name: "Dr. Me", body: "My view", created_at: "2030-01-02" },
  { id: "c2", case_id: caseId, author_id: "someone", author_name: "Dr. Other", body: "Another view", created_at: "2030-01-03" },
];
const photo = { id: "p1", case_id: caseId, storage_path: `${caseId}/33333333-3333-4333-8333-333333333333.png`, caption: "Before", uploaded_by: me, created_at: "2030-01-01" };

async function signIn(page: Page, fake: { approved?: boolean; author?: string }) {
  const user = { id: me, aud: "authenticated", role: "authenticated", email: "doc@example.com", user_metadata: {}, app_metadata: {} };
  const session = { access_token: "fake", refresh_token: "fake", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user };
  await page.context().addCookies([{ name: `sb-${new URL(supabase).hostname.split(".")[0]}-auth-token`, value: encodeURIComponent(JSON.stringify(session)), url: "http://127.0.0.1:3100" }]);
  const calls: { url: string; method: string; body: Buffer | null }[] = [];
  await page.route(`${supabase}/**`, (route) => {
    const request = route.request();
    const url = request.url();
    const method = request.method();
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    calls.push({ url, method, body: request.postDataBuffer() });
    const json = (body: unknown) => route.fulfill({ json: body, headers: cors });
    if (url.includes("/rpc/is_admin")) return json(false);
    if (url.includes("/rpc/is_approved_doctor")) return json(fake.approved !== false);
    if (url.includes("/object/sign/case-photos") && method === "POST") return json([{ path: photo.storage_path, signedURL: `/object/sign/case-photos/${photo.storage_path}?token=t`, error: null }]);
    if (url.includes("/object/sign/")) return route.fulfill({ body: png, contentType: "image/png", headers: cors });
    if (url.includes("/storage/v1/object/")) return json(method === "DELETE" ? [{}] : { Key: "k", Id: "i" });
    if (url.includes("/doctor_access")) return json([]);
    if (url.includes("/clinical_cases")) return json(method === "GET" ? (url.includes("id=eq.") ? [record(fake.author ?? me)] : [record(me)]) : method === "POST" ? { id: caseId } : [{ id: caseId }]);
    if (url.includes("/case_comments")) return json(method === "GET" ? comments : [{ id: "new" }]);
    if (url.includes("/case_photos")) return json(method === "GET" ? [photo] : [{ id: "p1" }]);
    return json({});
  });
  return calls;
}

test.describe("case discussions", () => {
  test("loads no case data for an unapproved visitor", async ({ page }) => {
    const calls = await signIn(page, { approved: false });
    await page.goto(`/doctor/cases/${caseId}`);
    await expect(page.getByRole("heading", { name: "Request Doctor Access" })).toBeVisible();
    expect(calls.filter((c) => /clinical_cases|case_comments|case_photos|storage/.test(c.url))).toEqual([]);
  });

  test("creates a case, refusing a phone number and missing consent", async ({ page }) => {
    const calls = await signIn(page, {});
    await page.goto("/doctor/cases");
    await page.getByRole("button", { name: "New case" }).click();
    const form = page.getByRole("form", { name: "New case" });
    await expect(form.getByRole("note").first()).toContainText("never enter names");
    await form.getByLabel("Case title").fill("Swelling, ring 98254 75586");
    await form.getByLabel("Patient age (years)").fill("40");
    await form.getByLabel("Patient sex").selectOption("Male");
    await form.getByLabel("Chief complaint").fill("Swelling");
    await form.getByRole("button", { name: "Save case" }).click();
    await expect(form.getByText("Remove the phone number", { exact: false })).toBeVisible();
    await expect(form.getByText("Confirm this before saving.")).toBeVisible();
    expect(calls.filter((c) => c.method === "POST" && c.url.includes("clinical_cases"))).toEqual([]);
    await form.getByLabel("Case title").fill("Swelling");
    await form.getByRole("checkbox").check();
    await form.getByRole("button", { name: "Save case" }).click();
    await expect(page).toHaveURL(new RegExp(`/doctor/cases/${caseId}$`));
    expect(JSON.parse(String(calls.find((c) => c.method === "POST" && c.url.includes("clinical_cases"))?.body))).toMatchObject({ patient_age_sex: "40 / Male", consent_confirmed: true });
  });

  test("lets the author upload and delete photos through private links", async ({ page }) => {
    const calls = await signIn(page, {});
    page.on("dialog", (d) => void d.accept());
    await page.goto(`/doctor/cases/${caseId}`);
    await expect(page.getByRole("img", { name: "Before" })).toHaveAttribute("src", /object\/sign\/case-photos\/.+token=/);
    const form = page.getByRole("form", { name: "Upload a photo" });
    const input = form.getByLabel(/^Photo/);
    await input.setInputFiles({ name: "x.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") });
    await expect(form.getByText("Choose a JPEG, PNG or WebP photo.")).toBeVisible();
    await input.setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("not really a picture") });
    await form.getByRole("button", { name: "Upload photo" }).click();
    await expect(page.locator("main").getByRole("alert").filter({ hasText: "not a JPEG" })).toBeVisible();
    const uploads = () => calls.filter((c) => c.method === "POST" && /storage\/v1\/object\/case-photos\//.test(c.url));
    expect(uploads()).toEqual([]);
    await input.setInputFiles({ name: "Ramesh Patel.png", mimeType: "image/png", buffer: png });
    await form.getByRole("button", { name: "Upload photo" }).click();
    await expect(form.getByText("Photo uploaded.")).toBeVisible();
    expect(uploads()).toHaveLength(1);
    expect(uploads()[0].url).not.toContain("Ramesh");
    await page.getByRole("button", { name: "Delete photo: Before" }).click();
    await expect.poll(() => calls.filter((c) => c.method === "DELETE").map((c) => (c.url.includes("/storage/") ? "file" : "row"))).toEqual(["file", "row"]);
  });

  test("lets another doctor comment and delete only their own comment", async ({ page }) => {
    const calls = await signIn(page, { author: "someone" });
    await page.goto(`/doctor/cases/${caseId}`);
    await expect(page.getByText("Another view")).toBeVisible();
    await expect(page.getByRole("button", { name: "Delete comment by Dr. Me" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Delete comment by Dr. Other" })).toHaveCount(0);
    await expect(page.getByRole("form", { name: "Upload a photo" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Delete case|Delete photo|Mark resolved/ })).toHaveCount(0);
    await page.getByLabel(/^Your comment/).fill("Suggest a radiograph");
    await page.getByRole("button", { name: "Post comment" }).click();
    await expect(page.getByLabel(/^Your comment/)).toHaveValue("");
    expect(JSON.parse(String(calls.find((c) => c.method === "POST" && c.url.includes("case_comments"))?.body))).toEqual({ case_id: caseId, body: "Suggest a radiograph" });
  });
});
