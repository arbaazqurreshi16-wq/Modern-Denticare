import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  categoryLabels, checkContact, checkInvite, checkRestock, cleanPhone, contactCategories, filterContacts, filterRestock, portalError,
  restockLocations, restockStatuses, urgencies, type Contact, type RestockItem,
} from "@/lib/portal/portal";

const contact = { category: "lab", name: " City Lab ", phone: "98254 75586", alt_phone: "", location: "Bharuch", notes: "" };
const item = { item_name: " Gloves ", category: "Consumables", clinic_location: "Modern Denticare, Rajpardi", quantity_needed: "5", urgency: "normal", notes: "" };
const errorKeys = (r: { ok: boolean; errors?: object }) => Object.keys(r.errors ?? {});

describe("contact validation", () => {
  it("trims and cleans a valid contact", () => {
    expect(checkContact(contact)).toEqual({ ok: true, value: { ...contact, name: "City Lab", phone: "9825475586" } });
  });
  it("accepts landlines and country codes", () => {
    expect(cleanPhone("+91 (02645) 22-1234")).toBe("+9102645221234");
    expect(checkContact({ ...contact, phone: "221234", alt_phone: "+91 98254 75586" }).ok).toBe(true);
  });
  it.each([
    ["category", { category: "driver" }], ["name", { name: " " }], ["phone", { phone: "12" }], ["phone", { phone: "javascript:alert(1)" }],
    ["alt_phone", { alt_phone: "abc" }], ["location", { location: "a".repeat(121) }], ["notes", { notes: "a".repeat(401) }],
  ])("rejects a bad %s", (field, change) => {
    expect(errorKeys(checkContact({ ...contact, ...change }))).toEqual([field]);
  });
});

describe("restock validation", () => {
  it("returns a clean item with a numeric quantity", () => {
    expect(checkRestock(item)).toMatchObject({ ok: true, value: { item_name: "Gloves", quantity_needed: 5 } });
  });
  it.each(["", "0", "-1", "1.5", "1e3", "10001", "many"])("rejects the quantity '%s'", (quantity_needed) => {
    expect(errorKeys(checkRestock({ ...item, quantity_needed }))).toEqual(["quantity_needed"]);
  });
  it.each([["item_name", ""], ["category", "x"], ["clinic_location", ""], ["urgency", "now"], ["notes", "a".repeat(401)]])("rejects a bad %s", (field, value) => {
    expect(errorKeys(checkRestock({ ...item, [field]: value }))).toEqual([field]);
  });
});

describe("invite validation", () => {
  it("lower-cases the email", () => {
    expect(checkInvite({ email: " Doc@Example.COM ", full_name: "Dr. A", role_label: "" })).toMatchObject({ ok: true, value: { email: "doc@example.com" } });
  });
  it("rejects a bad email, name and role", () => {
    expect(errorKeys(checkInvite({ email: "doc@", full_name: "", role_label: "a".repeat(61) }))).toEqual(["email", "full_name", "role_label"]);
  });
});

describe("filtering", () => {
  const c = (name: string, category: Contact["category"], extra: Partial<Contact> = {}): Contact => ({ id: name, name, category, phone: "123456", alt_phone: "", location: "", notes: "", updated_at: "", ...extra });
  const contacts = [c("Zed", "plumber"), c("Amit", "lab", { location: "Ankleshwar" }), c("Bina", "lab")];

  it("filters contacts by category and search, sorted by name", () => {
    expect(filterContacts(contacts, "all").map((x) => x.name)).toEqual(["Amit", "Bina", "Zed"]);
    expect(filterContacts(contacts, "lab").map((x) => x.name)).toEqual(["Amit", "Bina"]);
    expect(filterContacts(contacts, "all", " ankle ").map((x) => x.name)).toEqual(["Amit"]);
    expect(filterContacts(contacts, "electrician")).toEqual([]);
    expect(contacts[0].name).toBe("Zed");
  });

  const r = (id: string, over: Partial<RestockItem>): RestockItem => ({ id, item_name: id, category: "x", clinic_location: "A", quantity_needed: 1, urgency: "normal", status: "needed", notes: "", updated_by_name: "", updated_at: "2030-01-01", ...over });
  const items = [r("low", { urgency: "low" }), r("old", {}), r("new", { updated_at: "2030-02-01" }), r("rush", { urgency: "urgent", clinic_location: "B" }), r("done", { status: "restocked" })];

  it("filters restock items by status and location, most urgent and newest first", () => {
    expect(filterRestock(items, "needed", "all").map((x) => x.id)).toEqual(["rush", "new", "old", "low"]);
    expect(filterRestock(items, "all", "B").map((x) => x.id)).toEqual(["rush"]);
    expect(filterRestock(items, "ordered", "all")).toEqual([]);
  });
  it("lists the clinic location and any others in use, once", () => {
    expect(restockLocations([{ clinic_location: "B" }, { clinic_location: "B" }])).toEqual(["Modern Denticare, Rajpardi", "B"]);
  });
});

describe("error messages", () => {
  it("explains known codes and hides everything else", () => {
    expect(portalError("doctor_invited")).toMatch(/invite code/i);
    expect(portalError('relation "doctor_access" does not exist')).toBe("That did not work. Please try again.");
    expect(portalError(undefined)).toBe("That did not work. Please try again.");
  });
});

describe("schema.sql stays in step with the portal", () => {
  const sql = readFileSync("supabase/schema.sql", "utf8");
  const list = (values: readonly string[]) => values.map((v) => `'${v}'`).join(", ");
  it("uses the same categories, urgencies and statuses", () => {
    expect(sql).toContain(`category in (${list(contactCategories)})`);
    expect(Object.keys(categoryLabels)).toEqual([...contactCategories]);
    expect(sql).toContain(`status in (${list(restockStatuses)})`);
    expect(sql).toContain(`urgency in (${list([...urgencies].reverse())})`);
  });
  it("never lets the browser write doctor access or read invite codes", () => {
    expect(sql).not.toMatch(/grant[^;]*(insert|update|delete)[^;]*on public\.doctor_access/i);
    expect(sql).not.toMatch(/grant[^;]*on public\.doctor_invites/i);
    expect(sql).not.toMatch(/create policy[^;]*on public\.doctor_invites/i);
  });
});
