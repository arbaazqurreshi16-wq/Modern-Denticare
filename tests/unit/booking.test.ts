import { describe, expect, it } from "vitest";
import { addDays, normalisePhone, validateBooking, type BookingValues } from "@/lib/booking";

// Wednesday 2030-01-09, 10:00 at the clinic (04:30 UTC).
const now = new Date("2030-01-09T04:30:00Z");
const good: BookingValues = { name: "Asha Patel", phone: "98254 75586", branch: "rajpardi", service: "not-sure", date: "2030-01-10", slot: "morning", notes: "" };

describe("normalisePhone", () => {
  it.each([["9825475586"], ["+91 98254 75586"], ["098254-75586"], ["(98254) 75586"]])("accepts %s", (input) => {
    expect(normalisePhone(input)).toBe("9825475586");
  });
  it.each([["12345"], ["5825475586"], ["abcdefghij"], ["98254755861"], [""]])("rejects %s", (input) => {
    expect(normalisePhone(input)).toBeNull();
  });
});

describe("addDays", () => {
  it("handles month and year ends", () => {
    expect(addDays("2030-01-31", 1)).toBe("2030-02-01");
    expect(addDays("2030-12-31", 1)).toBe("2031-01-01");
  });
});

describe("validateBooking", () => {
  it("accepts a valid request", () => {
    expect(validateBooking(good, now)).toEqual({});
  });
  it("requires a real name and phone", () => {
    const e = validateBooking({ ...good, name: "1", phone: "123" }, now);
    expect(e.name).toBeTruthy();
    expect(e.phone).toBeTruthy();
  });
  it("rejects unknown clinic, treatment and time slot", () => {
    const e = validateBooking({ ...good, branch: "x", service: "magic", slot: "midnight" }, now);
    expect(e.branch && e.service && e.slot).toBeTruthy();
  });
  it("rejects past dates, far-future dates, malformed dates and Sundays", () => {
    expect(validateBooking({ ...good, date: "2030-01-08" }, now).date).toBeTruthy();
    expect(validateBooking({ ...good, date: "2031-01-01" }, now).date).toBeTruthy();
    expect(validateBooking({ ...good, date: "tomorrow" }, now).date).toBeTruthy();
    expect(validateBooking({ ...good, date: "2030-01-13" }, now).date).toMatch(/closed on Sunday/);
  });
  it.each(["2030-02-31", "2030-04-31", "2030-13-01", "2030-00-10"])("rejects the impossible date %s", (date) => {
    expect(validateBooking({ ...good, date }, now).date).toBe("Choose a date.");
  });
  it("rejects a time of day that has already passed today", () => {
    const afternoon = new Date("2030-01-09T10:00:00Z"); // 15:30 at the clinic
    expect(validateBooking({ ...good, date: "2030-01-09", slot: "morning" }, afternoon).slot).toBeTruthy();
    expect(validateBooking({ ...good, date: "2030-01-09", slot: "late" }, afternoon)).toEqual({});
  });
});
