import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  bloodGroups, checkPatient, checkTreatment, checkXray, filterTreatments, filterXrays, formatPatientCode, isDate, isFdiTooth, keepsOriginal,
  maxXrayBytes, modalities, readPatientCode, searchText, toothName, treatmentStatuses, xrayFileError, type Modality, type TreatmentStatus,
} from "@/lib/portal/patients";

const patient = { full_name: " Test Patient ", phone: "98254 75586", age: "34", sex: "Female", blood_group: "O+", clinic_branch: "Modern Denticare, Rajpardi", allergies: "", medical_history: "", consent: true };
const treatment = { tooth_number: "36", procedure_name: "Composite filling", diagnosis: "", treatment_notes: "", status: "planned", visit_date: "2026-12-05" };
const xray = { modality: "rvg", tooth_region: "36", notes: "", taken_on: "2026-12-05" };
const keys = (r: { ok: boolean; errors?: object }) => Object.keys(r.errors ?? {});

describe("patient codes", () => {
  it("pads to four digits and grows beyond them", () => {
    expect(formatPatientCode(2026, 7)).toBe("MD-2026-0007");
    expect(formatPatientCode(2027, 123456)).toBe("MD-2027-123456");
  });
  it.each([[2026, 0], [2026, -1], [2026, 1.5], [26, 1]])("rejects year %s, number %s", (year, number) => {
    expect(() => formatPatientCode(year, number)).toThrow(RangeError);
  });
  it.each(["MD-2026-0007", "md-2026-7", " md 2026 0007 ", "MD2026-7"])("reads '%s'", (value) => {
    expect(readPatientCode(value)).toBe("MD-2026-0007");
  });
  it.each(["", "MD-2026", "MD-2026-0", "AB-2026-0001", "Madhav", "9825475586"])("does not treat '%s' as a code", (value) => {
    expect(readPatientCode(value)).toBeNull();
  });
});

describe("search and filtering", () => {
  it("tidies search text and completes typed codes", () => {
    expect(searchText("  asha    patel ")).toBe("asha patel");
    expect(searchText("md 2026 12")).toBe("MD-2026-0012");
    expect(searchText("\u0000" + "a".repeat(200))).toHaveLength(80);
    expect(searchText("%_,()")).toBe("%_,()");
  });
  const t = (id: string, status: TreatmentStatus, tooth_number: string, visit_date: string, created_at = "1") => ({ id, status, tooth_number, visit_date, created_at });
  const log = [t("a", "planned", "36", "2026-01-01"), t("b", "completed", "11", "2026-03-01"), t("c", "completed", "36", "2026-03-01", "2")];
  it("filters treatments by status and tooth, newest visit first", () => {
    expect(filterTreatments(log, "all").map((r) => r.id)).toEqual(["c", "b", "a"]);
    expect(filterTreatments(log, "completed", " 36 ").map((r) => r.id)).toEqual(["c"]);
    expect(filterTreatments(log, "in_progress")).toEqual([]);
    expect(log[0].id).toBe("a");
  });
  it("filters images by type, newest first", () => {
    const x = (modality: Modality, taken_on: string) => ({ modality, taken_on, created_at: "" });
    const list = [x("opg", "2025-01-01"), x("rvg", "2026-01-01"), x("opg", "2026-02-01")];
    expect(filterXrays(list, "opg").map((r) => r.taken_on)).toEqual(["2026-02-01", "2025-01-01"]);
    expect(filterXrays(list, "all")).toHaveLength(3);
  });
});

describe("tooth notation", () => {
  it.each(["11", "18", "48", "51", "85"])("accepts %s", (code) => expect(isFdiTooth(code)).toBe(true));
  it.each(["", "0", "10", "19", "49", "50", "56", "86", "91", "111", "ab"])("rejects '%s'", (code) => expect(isFdiTooth(code)).toBe(false));
  it("names the position", () => {
    expect(toothName("16")).toBe("Tooth 16 (upper right)");
    expect(toothName("26")).toBe("Tooth 26 (upper left)");
    expect(toothName("36")).toBe("Tooth 36 (lower left)");
    expect(toothName("85")).toBe("Tooth 85 (lower right, primary)");
    expect(toothName("")).toBe("Whole mouth");
  });
});

describe("record validation", () => {
  it("returns a clean patient", () => {
    const result = checkPatient(patient, true);
    expect(result).toMatchObject({ ok: true, value: { full_name: "Test Patient", phone: "9825475586", age: 34 } });
    expect(result.ok && "consent" in result.value).toBe(false);
  });
  it.each([["full_name", "A"], ["phone", "12"], ["age", "121"], ["age", "ten"], ["sex", ""], ["blood_group", "Z+"], ["clinic_branch", ""], ["allergies", "a".repeat(501)], ["medical_history", "a".repeat(4001)]])("rejects a bad %s", (field, value) => {
    expect(keys(checkPatient({ ...patient, [field]: value }, true))).toEqual([field]);
  });
  it("needs consent for a new patient only, and allows an unknown blood group", () => {
    expect(keys(checkPatient({ ...patient, consent: false }, true))).toEqual(["consent"]);
    expect(checkPatient({ ...patient, consent: false, blood_group: "" }, false).ok).toBe(true);
  });
  it("checks treatments", () => {
    expect(checkTreatment(treatment).ok).toBe(true);
    expect(checkTreatment({ ...treatment, tooth_number: "" }).ok).toBe(true);
    expect(keys(checkTreatment({ ...treatment, tooth_number: "99", procedure_name: "", status: "done", visit_date: "2026-02-30" }))).toEqual(["tooth_number", "procedure_name", "status", "visit_date"]);
  });
  it("checks dates", () => {
    expect(isDate("2028-02-29")).toBe(true);
    for (const bad of ["", "2027-02-29", "1949-12-31", "05/12/2026", "2026-13-01"]) expect(isDate(bad)).toBe(false);
  });
  it("checks image details", () => {
    expect(checkXray(xray, "2026-12-05").ok).toBe(true);
    expect(keys(checkXray({ ...xray, modality: "mri", taken_on: "2026-12-06" }, "2026-12-05"))).toEqual(["modality", "taken_on"]);
  });
});

describe("X-ray files", () => {
  it.each(["image/jpeg", "image/png", "image/webp"])("accepts %s up to 10 MB", (type) => {
    expect(xrayFileError({ type, size: maxXrayBytes })).toBeNull();
  });
  it.each(["image/gif", "image/tiff", "image/bmp", "image/svg+xml", "application/pdf", "", "toString"])("rejects the type '%s'", (type) => {
    expect(xrayFileError({ type, size: 10 })).toMatch(/JPG, PNG, WEBP/);
  });
  it("explains DICOM, empty and oversized files", () => {
    expect(xrayFileError({ type: "", size: 10, name: "scan.DCM" })).toMatch(/DICOM/);
    expect(xrayFileError({ type: "application/dicom", size: 10 })).toMatch(/DICOM/);
    expect(xrayFileError({ type: "image/png", size: 0 })).toMatch(/empty/);
    expect(xrayFileError({ type: "image/png", size: maxXrayBytes + 1 })).toMatch(/10 MB/);
  });
  it("keeps radiographs unaltered and redraws photos", () => {
    expect(modalities.filter(keepsOriginal)).toEqual(["rvg", "opg", "cbct"]);
  });
});

describe("schema.sql stays in step with patient records", () => {
  const sql = readFileSync("supabase/schema.sql", "utf8");
  const list = (values: readonly string[]) => values.map((v) => `'${v}'`).join(", ");
  it("uses the same choices and limits", () => {
    expect(sql).toContain(`modality in (${list(modalities)})`);
    expect(sql).toContain(`status in (${list(treatmentStatuses)})`);
    expect(sql).toContain(`blood_group in ('', ${list(bloodGroups)})`);
    expect(sql).toContain(`'clinical-xray-vault', false, ${maxXrayBytes},`);
  });
  it("gives visitors no access, and nobody can write the history", () => {
    const section = sql.slice(sql.indexOf("-- ---- Patient records ----\ndrop policy"), sql.indexOf("-- ---- Billing and finance ----"));
    expect(section).not.toMatch(/to (anon|public)\b/);
    expect(section.match(/create policy/g)).toHaveLength(15);
    expect(sql).not.toMatch(/grant[^;]*(insert|update|delete)[^;]*public\.patient_audit/);
  });
});
