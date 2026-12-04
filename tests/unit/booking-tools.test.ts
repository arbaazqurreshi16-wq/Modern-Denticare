import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { booking, locations, services } from "@/data/clinic";
import { bookingToolDefinitions, checkDraft, clinicHours, createBookingSchema, parseSubmission, readInput } from "@/lib/ayan/booking-tools";

// Wednesday 2030-01-09, 10:00 at the clinic.
const now = new Date("2030-01-09T04:30:00Z");
const good = { name: " Asha Patel ", phone: "+91 98254 75586", branch: "rajpardi", service: "dentures", date: "2030-01-10", slot: "morning", consent: true };

describe("tool schemas", () => {
  it("never let the model take or send personal details", () => {
    for (const tool of bookingToolDefinitions) {
      expect(Object.keys(tool.input_schema.properties)).not.toEqual(expect.arrayContaining(["name"]));
      expect(Object.keys(tool.input_schema.properties)).not.toContain("phone");
      expect(tool.input_schema.additionalProperties).toBe(false);
    }
    expect(bookingToolDefinitions.map((t) => t.name)).not.toContain("create_booking_request");
  });

  it.each([
    ["not an object", "x"], ["an array", []], ["an unknown field", { phone: "9825475586" }], ["a number", { date: 20300110 }],
    ["an over-long value", { date: "2030-01-10-extra" }], ["a prototype key", JSON.parse('{"__proto__":{"a":1}}')],
  ])("refuse %s", (_name, input) => {
    expect(readInput(bookingToolDefinitions[1].input_schema, input).ok).toBe(false);
  });

  it("require every needed field for a request", () => {
    const result = readInput(createBookingSchema, {});
    expect(result).toEqual({ ok: false, fields: ["name", "phone", "branch", "service", "date", "slot", "consent"] });
  });
});

describe("clinicHours", () => {
  it("gives today, hours and slots", () => {
    const info = clinicHours(undefined, now);
    expect(info.today).toBe("2030-01-09 (Wednesday)");
    expect(info.hours).toContain("Sunday: closed");
    expect(info.slots).toHaveLength(booking.slots.length);
  });
  it("shows what is possible on a date", () => {
    expect(clinicHours("2030-01-13", now)).toMatchObject({ requested: { weekday: "Sunday", open: false, availableSlots: [] } });
    expect(clinicHours("2030-01-10", now)).toMatchObject({ requested: { open: true, availableSlots: ["morning", "midday", "late"] } });
    expect(clinicHours("2030-01-08", now)).toMatchObject({ requested: { availableSlots: [] } });
    expect(clinicHours("2030-02-31", now)).toMatchObject({ requested: { error: expect.any(String) } });
  });
  it("drops slots that have passed today", () => {
    expect(clinicHours("2030-01-09", new Date("2030-01-09T10:00:00Z"))).toMatchObject({ requested: { availableSlots: ["late"] } });
  });
});

describe("checkDraft", () => {
  it("keeps valid choices", () => {
    expect(checkDraft({ slug: "dentures", date: "2030-01-10", slot: "late" }, now)).toEqual({ ok: true, errors: {}, draft: { service: "dentures", date: "2030-01-10", slot: "late" } });
  });
  it("accepts nothing chosen yet", () => {
    expect(checkDraft({}, now)).toEqual({ ok: true, errors: {}, draft: {} });
  });
  it("leaves out and explains invalid choices", () => {
    const check = checkDraft({ slug: "magic", date: "2030-01-13", slot: "midnight" }, now);
    expect(check.draft).toEqual({});
    expect(Object.keys(check.errors)).toEqual(["service", "date", "slot"]);
  });
});

describe("parseSubmission", () => {
  it("accepts a valid request and trims it", () => {
    expect(parseSubmission(good, now)).toMatchObject({ ok: true, spam: false, values: { name: "Asha Patel", notes: "" } });
  });
  it("marks a filled spam field", () => {
    expect(parseSubmission({ ...good, website: "x" }, now)).toMatchObject({ ok: true, spam: true });
  });
  it.each([
    ["no consent", { consent: false }], ["consent as text", { consent: "true" }], ["bad phone", { phone: "123" }], ["blank name", { name: "  " }],
    ["unknown clinic", { branch: "x" }], ["unknown treatment", { service: "magic" }], ["Sunday", { date: "2030-01-13" }], ["impossible date", { date: "2030-02-31" }],
    ["long notes", { notes: "a".repeat(401) }], ["extra field", { status: "confirmed" }],
  ])("rejects %s", (_name, change) => {
    expect(parseSubmission({ ...good, ...change }, now).ok).toBe(false);
  });
});

describe("schema.sql stays in step with the website", () => {
  const sql = readFileSync("supabase/schema.sql", "utf8");
  const table = sql.slice(sql.indexOf("create table if not exists public.bookings"), sql.indexOf("bookings_status_idx"));
  it("lists the same slots, clinics and booking window", () => {
    expect(table).toContain(`slot in (${booking.slots.map((s) => `'${s.id}'`).join(", ")})`);
    expect(table).toContain(`branch in (${locations.map((l) => `'${l.id}'`).join(", ")})`);
    expect(sql).toContain(`local_now::date + ${booking.maxDaysAhead}`);
    for (const s of booking.slots) expect(sql).toContain(s.end);
    for (const s of services) expect(s.slug).toMatch(/^[a-z0-9-]{1,60}$/);
  });
  it("gives visitors no direct access to the table", () => {
    expect(sql).toContain("revoke all on public.bookings from anon, authenticated;");
    expect(sql).not.toMatch(/grant[^;]*insert[^;]*on public\.bookings/i);
    expect(sql).not.toMatch(/grant[^;]*on public\.bookings to[^;]*anon/i);
  });
});
