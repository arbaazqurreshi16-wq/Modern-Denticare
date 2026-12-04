import { booking, locations, services } from "@/data/clinic";
import { clinicNow, days, formatTime } from "./hours";

export interface BookingValues {
  name: string;
  phone: string;
  branch: string;
  service: string;
  date: string;
  slot: string;
  notes: string;
}

export type BookingErrors = Partial<Record<keyof BookingValues, string>>;

export const notSure = "not-sure";

export const slotLabel = (slot: (typeof booking.slots)[number]) =>
  `${slot.label} (${formatTime(slot.start)} – ${formatTime(slot.end)})`;

/** Ten-digit Indian mobile number, or null. Accepts spaces, dashes, +91 or a leading 0. */
export function normalisePhone(input: string) {
  if (!/^\+?[\d\s()-]+$/.test(input.trim())) return null;
  let digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

export function addDays(isoDate: string, count: number) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** True only for a date that exists: "2030-02-31" is rejected rather than rolled into March. */
export function isRealDate(isoDate: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const date = new Date(`${isoDate}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === isoDate;
}

/** Noon UTC keeps the calendar date the same in every time zone. */
export const weekday = (isoDate: string) => days[(new Date(`${isoDate}T12:00:00Z`).getUTCDay() + 6) % 7];

export function validateBooking(values: BookingValues, now = new Date()): BookingErrors {
  const errors: BookingErrors = {};
  const today = clinicNow(now);
  const location = locations.find((l) => l.id === values.branch);
  const slot = booking.slots.find((s) => s.id === values.slot);

  const name = values.name.trim();
  if (name.length < 2 || !/\p{L}/u.test(name)) errors.name = "Enter the patient’s name.";
  if (!normalisePhone(values.phone)) errors.phone = "Enter a 10-digit mobile number.";
  if (!location) errors.branch = "Choose a clinic.";
  if (values.service !== notSure && !services.some((s) => s.slug === values.service)) {
    errors.service = "Choose a treatment, or “Not sure yet”.";
  }

  if (!isRealDate(values.date)) errors.date = "Choose a date.";
  else if (values.date < today.isoDate) errors.date = "Choose today or a later date.";
  else if (values.date > addDays(today.isoDate, booking.maxDaysAhead)) {
    errors.date = `Choose a date within the next ${booking.maxDaysAhead} days.`;
  } else if (location && !location.hours[weekday(values.date)]) {
    errors.date = `The clinic is closed on ${weekday(values.date)}. Choose another date.`;
  }

  if (!slot) errors.slot = "Choose a time of day.";
  else if (location && !errors.date) {
    const hours = location.hours[weekday(values.date)]!;
    if (slot.start >= hours.close || slot.end <= hours.open) errors.slot = "The clinic is not open then on this day.";
    else if (values.date === today.isoDate && today.time >= (slot.end < hours.close ? slot.end : hours.close)) {
      errors.slot = "That time has passed today. Choose a later time or date.";
    }
  }
  return errors;
}

export function bookingSummary(values: BookingValues): [string, string][] {
  const location = locations.find((l) => l.id === values.branch)!;
  const slot = booking.slots.find((s) => s.id === values.slot)!;
  const rows: [string, string][] = [
    ["Patient name", values.name.trim()],
    ["Phone", normalisePhone(values.phone)!],
    ["Clinic", location.name],
    ["Treatment", services.find((s) => s.slug === values.service)?.name ?? "Not sure yet"],
    ["Preferred date", `${values.date.split("-").reverse().join("/")} (${weekday(values.date)})`],
    ["Preferred time", slotLabel(slot)],
  ];
  if (values.notes.trim()) rows.push(["Notes", values.notes.trim()]);
  return rows;
}
