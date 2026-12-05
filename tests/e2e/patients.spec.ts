import { expect, test, type Page } from "@playwright/test";

// Project "supabase-configured". Everything is faked and every patient is invented.
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://dummy-project.supabase.co";
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const me = "11111111-1111-4111-8111-111111111111";
const id = "44444444-4444-4444-8444-444444444444";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEklEQVR4nGMQS3XBjhhI4wAAqUcVQUsDXjQAAAAASUVORK5CYII=", "base64");
// A JPEG header followed by a hidden marker: radiographs must arrive byte for byte.
const radiograph = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("ORIGINAL-RADIOGRAPH-BYTES")]);

const patient = { id, patient_code: "MD-2026-0001", full_name: "Test Patient", phone: "9000000000", age: 40, sex: "Male", blood_group: "B+", clinic_branch: "Modern Denticare, Rajpardi", allergies: "Penicillin", medical_history: "Diabetes", created_at: "2026-01-01", updated_at: "2026-01-01" };
const treatment = { id: "t1", patient_id: id, doctor_id: "someone", doctor_name: "Dr. Other", tooth_number: "36", procedure_name: "Root canal", diagnosis: "", treatment_notes: "", status: "planned", visit_date: "2026-02-01", created_at: "2026-02-01" };
const image = { id: "x1", patient_id: id, storage_path: `${id}/33333333-3333-4333-8333-333333333333.png`, modality: "opg", tooth_region: "", notes: "", taken_on: "2026-02-01", uploaded_by: "someone", created_at: "2026-02-01" };

async function signIn(page: Page, fake: { approved?: boolean; admin?: boolean }) {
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
    if (url.includes("/rpc/is_admin")) return json(fake.admin === true);
    if (url.includes("/rpc/is_approved_doctor")) return json(fake.admin === true || fake.approved !== false);
    if (url.includes("/rpc/search_patients")) return json([patient]);
    if (url.includes("/object/sign/clinical-xray-vault") && method === "POST") return json([{ path: image.storage_path, signedURL: `/object/sign/clinical-xray-vault/${image.storage_path}?token=t`, error: null }]);
    if (url.includes("/object/sign/")) return route.fulfill({ body: png, contentType: "image/png", headers: cors });
    if (url.includes("/storage/v1/object/")) return json(method === "DELETE" ? [{}] : { Key: "k", Id: "i" });
    if (url.includes("/doctor_access")) return json([]);
    if (url.includes("/patient_treatments")) return json(method === "GET" ? [treatment] : [{ id: "t2" }]);
    if (url.includes("/patient_xrays")) return json(method === "GET" ? [image] : [{ id: "x2" }]);
    if (url.includes("/patient_audit")) return json([{ id: 1, table_name: "patients", action: "insert", actor_name: "Dr. Test", at: "2026-01-01T10:00:00Z" }]);
    if (url.includes("/patients")) return json(method === "GET" ? [patient] : method === "POST" ? { id } : [{ id }]);
    return json({});
  });
  return calls;
}

test.describe("patient records", () => {
  for (const path of ["/doctor/patients", `/doctor/patients/${id}`]) {
    test(`loads no patient data for an unapproved visitor on ${path.length > 20 ? "a chart" : "the directory"}`, async ({ page }) => {
      const calls = await signIn(page, { approved: false });
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Request Doctor Access" })).toBeVisible();
      expect(calls.filter((c) => /search_patients|\/patients|patient_|storage/.test(c.url))).toEqual([]);
    });
  }

  test("searches without putting the text in the address, and registers a patient", async ({ page }) => {
    const calls = await signIn(page, {});
    await page.goto("/doctor/patients");
    await page.getByLabel("Search by name, phone or patient code").fill("md 2026 1");
    await expect.poll(() => calls.filter((c) => c.url.includes("search_patients")).map((c) => JSON.parse(String(c.body)).p_query)).toContain("MD-2026-0001");
    expect(calls.some((c) => /2026/.test(c.url))).toBe(false);
    await expect(page.getByText("Allergy alert")).toBeVisible();

    await page.getByRole("button", { name: "Register patient" }).click();
    const form = page.getByRole("form", { name: "Register patient" });
    await form.getByLabel("Full name").fill("Invented Person");
    await form.getByLabel("Phone").fill("90000 00001");
    await form.getByLabel("Age (years)").fill("25");
    await form.getByLabel("Sex").selectOption("Female");
    await form.getByRole("button", { name: "Save patient" }).click();
    await expect(form.getByText("Record the patient’s consent before saving.")).toBeVisible();
    await form.getByRole("checkbox").check();
    await form.getByRole("button", { name: "Save patient" }).click();
    await expect(page).toHaveURL(new RegExp(`/doctor/patients/${id}$`));
    const sent = JSON.parse(String(calls.find((c) => c.method === "POST" && /\/rest\/v1\/patients/.test(c.url))?.body));
    expect(sent).toMatchObject({ full_name: "Invented Person", phone: "9000000001", age: 25, consent_confirmed: true });
    expect(sent).not.toHaveProperty("patient_code");
  });

  test("shows a chart to a doctor without others' or admin controls, and uploads a radiograph unaltered", async ({ page }) => {
    const calls = await signIn(page, {});
    await page.goto(`/doctor/patients/${id}`);
    await expect(page).toHaveTitle(/^Patient chart/);
    await expect(page.getByRole("group", { name: "Medical alerts" })).toContainText("Allergy alert: Penicillin");
    await expect(page.getByText("Tooth 36 (lower left)", { exact: false })).toBeVisible();
    await expect(page.getByRole("img", { name: /^OPG/ })).toHaveAttribute("src", /clinical-xray-vault\/.+token=/);
    await expect(page.getByRole("button", { name: /Delete/ })).toHaveCount(0);
    await expect(page.getByLabel("Status of Root canal")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Record history (admin)" })).toHaveCount(0);

    await page.getByRole("button", { name: "Add treatment" }).click();
    const add = page.getByRole("form", { name: "Add treatment" });
    await add.getByLabel(/^Tooth/).fill("99");
    await add.getByLabel("Procedure").fill("Filling");
    await add.getByRole("button", { name: "Save treatment" }).click();
    await expect(add.getByText("Use an FDI number", { exact: false })).toBeVisible();
    await add.getByLabel(/^Tooth/).fill("46");
    await add.getByRole("button", { name: "Save treatment" }).click();
    await expect(add).toHaveCount(0);

    const form = page.getByRole("form", { name: "Upload an image" });
    const uploads = () => calls.filter((c) => c.method === "POST" && /storage\/v1\/object\/clinical-xray-vault\//.test(c.url));
    await form.getByLabel("Image type").selectOption("rvg");
    await form.getByLabel(/^Image file/).setInputFiles({ name: "scan.dcm", mimeType: "application/dicom", buffer: Buffer.from("DICM") });
    await expect(form.getByText("DICOM files are not supported", { exact: false })).toBeVisible();
    await form.getByLabel(/^Image file/).setInputFiles({ name: "Test Patient 36.jpg", mimeType: "image/jpeg", buffer: radiograph });
    await form.getByRole("button", { name: "Upload image" }).click();
    await expect(form.getByText("Image uploaded.")).toBeVisible();
    expect(uploads()).toHaveLength(1);
    expect(uploads()[0].body?.includes(radiograph)).toBe(true);
    expect(uploads()[0].url).not.toMatch(/Patient/);
  });

  test("gives an admin delete controls and the record history, removing files first", async ({ page }) => {
    const calls = await signIn(page, { admin: true });
    page.on("dialog", (d) => void d.accept());
    await page.goto(`/doctor/patients/${id}`);
    await expect(page.getByText("Dr. Test added patient details", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "Delete patient" }).click();
    await expect(page).toHaveURL(/\/doctor\/patients$/);
    expect(calls.filter((c) => c.method === "DELETE").map((c) => (c.url.includes("/storage/") ? "files" : "patient"))).toEqual(["files", "patient"]);
  });
});
