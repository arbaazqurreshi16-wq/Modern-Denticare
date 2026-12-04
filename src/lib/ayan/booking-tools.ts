/**
 * Typed booking tools. The first three may be called by the model and never take personal details.
 * `create_booking_request` runs only on the server, after the visitor presses send on the booking card.
 */
import { booking, locations, services } from "@/data/clinic";
import { addDays, isRealDate, notSure, slotLabel, validateBooking, weekday, type BookingErrors, type BookingValues } from "@/lib/booking";
import { clinicNow, days, formatTime } from "@/lib/hours";
import type { BookingDraft } from "./types";

const text = (maxLength: number) => ({ type: "string" as const, maxLength });
const slugSchema = { type: "string" as const, enum: services.map((s) => s.slug) };
const dateSchema = { ...text(10), description: "Date as YYYY-MM-DD, at the clinic." };
const slotSchema = { type: "string" as const, enum: booking.slots.map((s) => s.id) };
const object = <P extends Record<string, object>>(properties: P, required: (keyof P & string)[] = []) =>
  ({ type: "object" as const, properties, required, additionalProperties: false });

/** Tools offered to the model. */
export const bookingToolDefinitions = [
  { name: "get_clinic_hours", description: "Get today's date at the clinic, its location, weekly hours and appointment time slots. Pass a date to see whether it is open then.", input_schema: object({ date: dateSchema }) },
  { name: "check_booking_request", description: "Check a preferred treatment, date and time slot before showing the booking card. It does not book anything. Never pass names or phone numbers.", input_schema: object({ slug: slugSchema, date: dateSchema, slot: slotSchema }) },
  { name: "prepare_booking", description: "Show the visitor a booking card, with treatment, date and slot filled in if known. The visitor types their own name and phone there. This does not book anything.", input_schema: object({ slug: slugSchema, date: dateSchema, slot: slotSchema }) },
];

/** Schema for the server-only tool. It is deliberately not part of `bookingToolDefinitions`. */
export const createBookingSchema = object(
  {
    name: text(80), phone: text(20), branch: { type: "string" as const, enum: locations.map((l) => l.id) },
    service: { type: "string" as const, enum: [notSure, ...services.map((s) => s.slug)] },
    date: dateSchema, slot: slotSchema, notes: text(400), consent: { type: "boolean" as const }, website: text(200),
  },
  ["name", "phone", "branch", "service", "date", "slot", "consent"],
);

type Schema = { properties: Record<string, { type?: string; maxLength?: number; enum?: string[] }>; required: string[] };

/** Strict check of tool input: a plain object, only known fields, right types and lengths. Enum values are checked by the caller. */
export function readInput(schema: Schema, input: unknown): { ok: true; value: Record<string, unknown> } | { ok: false; fields: string[] } {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, fields: [] };
  const value = input as Record<string, unknown>;
  const bad = Object.keys(value).filter((k) => !Object.hasOwn(schema.properties, k));
  for (const [key, rule] of Object.entries(schema.properties)) {
    const v = value[key];
    if (v === undefined) { if (schema.required.includes(key)) bad.push(key); }
    else if (typeof v !== rule.type || (typeof v === "string" && rule.maxLength !== undefined && v.length > rule.maxLength)) bad.push(key);
  }
  return bad.length ? { ok: false, fields: bad } : { ok: true, value };
}

const location = () => locations[0];

export function clinicHours(date?: string, now = new Date()) {
  const place = location();
  const today = clinicNow(now);
  const base = {
    today: `${today.isoDate} (${today.day})`,
    location: place.name,
    address: [...place.addressLines, place.city, place.district, place.postalCode].join(", "),
    hours: days.map((d) => { const h = place.hours[d]; return `${d}: ${h ? `${formatTime(h.open)} to ${formatTime(h.close)}` : "closed"}`; }),
    slots: booking.slots.map((s) => ({ id: s.id, label: slotLabel(s) })),
    latestDate: addDays(today.isoDate, booking.maxDaysAhead),
  };
  if (date === undefined) return base;
  if (!isRealDate(date)) return { ...base, requested: { date, error: "That is not a real date. Use YYYY-MM-DD." } };
  const day = weekday(date);
  const openSlots = booking.slots.filter((s) => !checkDraft({ date, slot: s.id }, now).errors.slot && !checkDraft({ date }, now).errors.date);
  return { ...base, requested: { date, weekday: day, open: Boolean(place.hours[day]), availableSlots: openSlots.map((s) => s.id), note: "Slots show opening hours, not free appointments. The clinic confirms each request." } };
}

export interface DraftCheck { ok: boolean; draft: BookingDraft; errors: Pick<BookingErrors, "service" | "date" | "slot"> }

/** Checks only the non-personal parts. Invalid parts are left out of the returned draft. */
export function checkDraft(input: { slug?: string; date?: string; slot?: string }, now = new Date()): DraftCheck {
  const { slug, date, slot } = input;
  const found = validateBooking({ name: "", phone: "", notes: "", branch: location().id, service: slug ?? notSure, date: date ?? "", slot: slot ?? "" }, now);
  const errors: DraftCheck["errors"] = {};
  if (slug !== undefined && found.service) errors.service = found.service;
  if (date !== undefined && found.date) errors.date = found.date;
  if (slot !== undefined && found.slot) errors.slot = found.slot;
  return {
    ok: Object.keys(errors).length === 0,
    errors,
    draft: {
      ...(slug !== undefined && !errors.service ? { service: slug } : {}),
      ...(date !== undefined && !errors.date ? { date } : {}),
      ...(slot !== undefined && !errors.slot ? { slot } : {}),
    },
  };
}

export type Submission =
  | { ok: true; values: BookingValues; spam: boolean }
  | { ok: false; error: string; fields: BookingErrors };

/** Validates the details sent by the booking card. */
export function parseSubmission(input: unknown, now = new Date()): Submission {
  const read = readInput(createBookingSchema, input);
  if (!read.ok) return { ok: false, error: "Some details are missing or not valid. Please check the form.", fields: {} };
  const v = read.value as Record<string, string> & { consent: boolean };
  if (v.consent !== true) return { ok: false, error: "Please tick the box so the clinic may contact you.", fields: {} };
  const values: BookingValues = { name: v.name.trim(), phone: v.phone, branch: v.branch, service: v.service, date: v.date, slot: v.slot, notes: (v.notes ?? "").replace(/\u0000/g, "").trim() };
  const fields = validateBooking(values, now);
  if (Object.keys(fields).length) return { ok: false, error: "Please correct the highlighted details.", fields };
  return { ok: true, values, spam: Boolean(v.website) };
}

/** One line per event. Pass outcomes and field names only: never names, phone numbers or notes. */
export function logEvent(evt: "ayan.tool" | "ayan.booking", data: { name?: string; outcome: string; fields?: string[] }) {
  console.log(JSON.stringify({ evt, ...data }));
}
