import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  caseStatuses, checkCaption, checkCase, checkComment, filterCases, hasPhoneNumber, isUuid, maxPhotoBytes, maxPhotosPerCase,
  phonePattern, photoFileError, photoPath, photoTypes, sexes, sniffPhotoType,
} from "@/lib/portal/cases";

const valid = { title: "Pain in lower molar", age: "34", sex: "Female", chief_complaint: "Pain on biting", clinical_notes: "", consent: true };
const keys = (v: Partial<typeof valid>) => { const r = checkCase({ ...valid, ...v }); return r.ok ? [] : Object.keys(r.errors); };

describe("phone number detection", () => {
  it.each(["9825475586", "call 98254 75586", "98254-75586", "982-547-5586", "+91 98254 75586", "02645 221234", "919825475586", "ફોન ૯૮૨૫૪૭૫૫૮૬", "९८२५४७५५८६"])("finds '%s'", (text) => {
    expect(hasPhoneNumber(text)).toBe(true);
  });
  it.each(["Teeth 11 12 13 21 22 23", "36, 37, 46, 47 carious", "BP 130/85, RBS 140", "Seen 12.05.2026 and 14.05.2026", "Working length 21.5 mm", "Pain for 10 days", "Shade A2, file 25 6 percent"])("leaves clinical text alone: '%s'", (text) => {
    expect(hasPhoneNumber(text)).toBe(false);
  });
});

describe("case validation", () => {
  it("builds the record from clean values", () => {
    expect(checkCase({ ...valid, title: "  Pain in lower molar " })).toEqual({ ok: true, value: { title: "Pain in lower molar", patient_age_sex: "34 / Female", chief_complaint: "Pain on biting", clinical_notes: "", consent_confirmed: true } });
  });
  it.each(["", "-1", "121", "3.5", "Ramesh", "34 years"])("rejects the age '%s'", (age) => expect(keys({ age })).toEqual(["age"]));
  it("accepts a baby and the oldest age", () => {
    expect(keys({ age: "0" })).toEqual([]);
    expect(keys({ age: "120" })).toEqual([]);
  });
  it("requires sex, title, complaint and consent", () => {
    expect(keys({ sex: "", title: " ", chief_complaint: "", consent: false }).sort()).toEqual(["chief_complaint", "consent", "sex", "title"]);
  });
  it.each(["title", "chief_complaint", "clinical_notes"] as const)("refuses a phone number in %s", (field) => {
    expect(keys({ [field]: "Reach on 98254 75586" })).toEqual([field]);
  });
  it("limits lengths", () => {
    expect(keys({ title: "a".repeat(121), chief_complaint: "a".repeat(301), clinical_notes: "a".repeat(4001) })).toHaveLength(3);
  });
  it("checks comments and captions", () => {
    expect(checkComment("  Agree. ")).toEqual({ ok: true, value: "Agree." });
    expect(checkComment("   ").ok).toBe(false);
    expect(checkComment("a".repeat(2001)).ok).toBe(false);
    expect(checkComment("ring 9825475586").ok).toBe(false);
    expect(checkCaption("")).toEqual({ ok: true, value: "" });
    expect(checkCaption("a".repeat(201)).ok).toBe(false);
    expect(checkCaption("9825475586").ok).toBe(false);
  });
});

describe("photo validation", () => {
  it.each(Object.keys(photoTypes))("accepts %s up to 5 MB", (type) => {
    expect(photoFileError({ type, size: maxPhotoBytes })).toBeNull();
  });
  it.each(["image/gif", "image/svg+xml", "image/heic", "application/pdf", "", "constructor"])("rejects the type '%s'", (type) => {
    expect(photoFileError({ type, size: 10 })).toMatch(/JPEG, PNG or WebP/);
  });
  it("rejects empty and oversized files", () => {
    expect(photoFileError({ type: "image/png", size: 0 })).toMatch(/empty/);
    expect(photoFileError({ type: "image/png", size: maxPhotoBytes + 1 })).toMatch(/5 MB/);
  });
  it("reads the real type from the first bytes", () => {
    expect(sniffPhotoType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffPhotoType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffPhotoType(new TextEncoder().encode("RIFF0000WEBP"))).toBe("image/webp");
    expect(sniffPhotoType(new TextEncoder().encode("RIFF0000WAVE"))).toBeNull();
    expect(sniffPhotoType(new TextEncoder().encode("<svg onload=x>"))).toBeNull();
    expect(sniffPhotoType(new Uint8Array())).toBeNull();
  });
  it("names files randomly inside the case folder", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(photoPath(id, "image/jpeg")).toMatch(new RegExp(`^${id}/[0-9a-f-]{36}\\.jpg$`));
    expect(photoPath(id, "image/jpeg")).not.toBe(photoPath(id, "image/jpeg"));
    expect(isUuid(id)).toBe(true);
    expect(isUuid("../admin")).toBe(false);
  });
});

describe("case filtering", () => {
  it("filters by status, newest first", () => {
    const rows = [{ status: "open" as const, created_at: "2030-01-01" }, { status: "resolved" as const, created_at: "2030-03-01" }, { status: "open" as const, created_at: "2030-02-01" }];
    expect(filterCases(rows, "open").map((r) => r.created_at)).toEqual(["2030-02-01", "2030-01-01"]);
    expect(filterCases(rows, "all")).toHaveLength(3);
  });
});

describe("schema.sql stays in step with the case module", () => {
  const sql = readFileSync("supabase/schema.sql", "utf8");
  it("uses the same phone rule, limits and choices", () => {
    expect(sql).toContain(`~ '${phonePattern}'`);
    expect(sql).toContain(`values ('case-photos', 'case-photos', false, ${maxPhotoBytes}, array[${Object.keys(photoTypes).map((t) => `'${t}'`).join(", ")}])`);
    expect(sql).toContain(`>= ${maxPhotosPerCase} then raise exception 'case_photo_limit'`);
    expect(sql).toContain(`status in (${caseStatuses.map((s) => `'${s}'`).join(", ")})`);
    expect(sql).toContain(`(${sexes.join("|")})$`);
  });
  it("gives visitors no access to case data or photos", () => {
    const section = sql.slice(sql.indexOf("-- ---- clinical_cases, case_comments"), sql.indexOf("-- ---- Patient records ----\ndrop policy"));
    expect(section.match(/create policy/g)).toHaveLength(13);
    expect(section).not.toMatch(/to (anon|public)\b/);
  });
});
