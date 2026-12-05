/**
 * Types, validation and filtering for the doctor portal. Pure functions.
 * The database (supabase/schema.sql) enforces the same limits: this only gives friendly messages.
 */
import { locations } from "@/data/clinic";

export const contactCategories = ["plumber", "electrician", "chair_mechanic", "senior_doctor", "lab", "other"] as const;
export type ContactCategory = (typeof contactCategories)[number];
export const categoryLabels: Record<ContactCategory, string> = {
  plumber: "Plumbers", electrician: "Electricians", chair_mechanic: "Chair Mechanics", senior_doctor: "Senior Doctors", lab: "Labs", other: "Other",
};

export const urgencies = ["urgent", "normal", "low"] as const;
export type Urgency = (typeof urgencies)[number];
export const restockStatuses = ["needed", "ordered", "restocked"] as const;
export type RestockStatus = (typeof restockStatuses)[number];

export type AccessStatus = "pending" | "approved" | "revoked";
export interface DoctorAccess { id: string; user_id: string | null; email: string; full_name: string; role_label: string; status: AccessStatus; created_at: string; approved_at: string | null }

export interface ContactValues { category: string; name: string; phone: string; alt_phone: string; location: string; notes: string }
export interface Contact extends ContactValues { id: string; category: ContactCategory; updated_at: string }

export interface RestockValues { item_name: string; category: string; clinic_location: string; quantity_needed: string; urgency: string; notes: string }
export interface RestockItem { id: string; item_name: string; category: string; clinic_location: string; quantity_needed: number; urgency: Urgency; status: RestockStatus; notes: string; updated_by_name: string; updated_at: string }

export type Errors<T> = Partial<Record<keyof T, string>>;
export type Checked<T, Clean> = { ok: true; value: Clean } | { ok: false; errors: Errors<T> };

const clean = (s: string) => s.replace(/\u0000/g, "").trim();
const between = (s: string, min: number, max: number) => s.length >= min && s.length <= max;

/** Keeps digits and a leading plus, so "98254 75586" and "(02645) 22-1234" are accepted. */
export const cleanPhone = (value: string) => value.trim().replace(/[\s()-]/g, "");
export const isPhone = (value: string) => /^\+?[0-9]{6,15}$/.test(value);

export function checkContact(v: ContactValues): Checked<ContactValues, ContactValues> {
  const value = { category: v.category, name: clean(v.name), phone: cleanPhone(v.phone), alt_phone: cleanPhone(v.alt_phone), location: clean(v.location), notes: clean(v.notes) };
  const errors: Errors<ContactValues> = {};
  if (!(contactCategories as readonly string[]).includes(value.category)) errors.category = "Choose a category.";
  if (!between(value.name, 2, 80)) errors.name = "Enter a name (2 to 80 letters).";
  if (!isPhone(value.phone)) errors.phone = "Enter a phone number with 6 to 15 digits.";
  if (value.alt_phone && !isPhone(value.alt_phone)) errors.alt_phone = "Enter 6 to 15 digits, or leave it empty.";
  if (value.location.length > 120) errors.location = "Keep this under 120 characters.";
  if (value.notes.length > 400) errors.notes = "Keep notes under 400 characters.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

export type NewRestockItem = Pick<RestockItem, "item_name" | "category" | "clinic_location" | "quantity_needed" | "urgency" | "notes">;

export function checkRestock(v: RestockValues): Checked<RestockValues, NewRestockItem> {
  const item_name = clean(v.item_name), category = clean(v.category), clinic_location = clean(v.clinic_location), notes = clean(v.notes);
  const quantity = /^\s*\d+\s*$/.test(v.quantity_needed) ? Number(v.quantity_needed) : Number.NaN;
  const errors: Errors<RestockValues> = {};
  if (!between(item_name, 2, 100)) errors.item_name = "Enter the item name (2 to 100 letters).";
  if (!between(category, 2, 40)) errors.category = "Enter a category (2 to 40 letters).";
  if (!between(clinic_location, 2, 60)) errors.clinic_location = "Choose a clinic location.";
  if (!(quantity >= 1 && quantity <= 10_000)) errors.quantity_needed = "Enter a whole number from 1 to 10,000.";
  if (!(urgencies as readonly string[]).includes(v.urgency)) errors.urgency = "Choose how urgent it is.";
  if (notes.length > 400) errors.notes = "Keep notes under 400 characters.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { item_name, category, clinic_location, quantity_needed: quantity, urgency: v.urgency as Urgency, notes } };
}

export interface InviteValues { email: string; full_name: string; role_label: string }

export function checkInvite(v: InviteValues): Checked<InviteValues, InviteValues> {
  const value = { email: v.email.trim().toLowerCase(), full_name: clean(v.full_name), role_label: clean(v.role_label) };
  const errors: Errors<InviteValues> = {};
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.email) || value.email.length > 254) errors.email = "Enter a valid email address.";
  if (!between(value.full_name, 2, 80)) errors.full_name = "Enter the doctor’s name.";
  if (value.role_label.length > 60) errors.role_label = "Keep the role under 60 characters.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

export function filterContacts<T extends Contact>(rows: T[], category: ContactCategory | "all", search = ""): T[] {
  const query = search.trim().toLowerCase();
  return rows
    .filter((c) => (category === "all" || c.category === category) && (!query || [c.name, c.phone, c.alt_phone, c.location, c.notes].some((f) => f.toLowerCase().includes(query))))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Matching items, most urgent first, then the most recently changed. */
export function filterRestock<T extends RestockItem>(rows: T[], status: RestockStatus | "all", location: string): T[] {
  return rows
    .filter((r) => (status === "all" || r.status === status) && (location === "all" || r.clinic_location === location))
    .sort((a, b) => urgencies.indexOf(a.urgency) - urgencies.indexOf(b.urgency) || b.updated_at.localeCompare(a.updated_at));
}

/** The website's clinic locations, plus any other location already used on a record. */
export const restockLocations = (rows: Pick<RestockItem, "clinic_location">[] = []) =>
  [...new Set([...locations.map((l) => l.name), ...rows.map((r) => r.clinic_location)])];

const messages: Record<string, string> = {
  doctor_invited: "This email has an invitation. Enter the invite code, or ask the clinic admin for a new one.",
  doctor_busy: "Too many requests are waiting. Please contact the clinic.",
  doctor_name: "Please check the name and role.",
  doctor_email: "Please check the email address.",
  doctor_already: "That account already has access.",
  doctor_login: "Please log in again.",
  doctor_forbidden: "Only the clinic admin can do that.",
};

/** Turns a database error code into plain words. The database’s own wording is never shown. */
export function portalError(message: string | undefined, fallback = "That did not work. Please try again.") {
  const code = Object.keys(messages).find((c) => message?.includes(c));
  return code ? messages[code] : fallback;
}
