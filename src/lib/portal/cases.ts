/**
 * Types and validation for clinical case discussions. Pure functions.
 * supabase/schema.sql enforces the same limits and the same phone-number rule.
 */
import type { Checked, Errors } from "./portal";

export const caseStatuses = ["open", "resolved"] as const;
export type CaseStatus = (typeof caseStatuses)[number];
export const sexes = ["Female", "Male", "Other"] as const;

export interface ClinicalCase { id: string; author_id: string | null; author_name: string; title: string; patient_age_sex: string; chief_complaint: string; clinical_notes: string; status: CaseStatus; created_at: string }
export interface CaseComment { id: string; case_id: string; author_id: string | null; author_name: string; body: string; created_at: string }
export interface CasePhoto { id: string; case_id: string; storage_path: string; caption: string; uploaded_by: string | null; created_at: string }

export const photoBucket = "case-photos";
export const maxPhotoBytes = 5 * 1024 * 1024;
export const maxPhotosPerCase = 12;
export const signedUrlSeconds = 300;
export const photoTypes = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
export type PhotoType = keyof typeof photoTypes;
export const isPhotoType = (type: string): type is PhotoType => Object.hasOwn(photoTypes, type);

/** Mobile, landline and international formats. Deliberately narrow, so lists of tooth numbers pass. */
export const phonePattern = "(^|[^0-9])([0-9]{10,}|[6-9][0-9]{4}[ .-][0-9]{5}|[6-9][0-9]{2}[ .-][0-9]{3}[ .-][0-9]{4}|0[0-9]{2,4}[ -][0-9]{6,8}|[+][0-9][0-9 ()-]{8,}[0-9])($|[^0-9])";
const phone = new RegExp(phonePattern);
const asciiDigits = (s: string) => s.replace(/[०-९૦-૯]/g, (d) => String(d.charCodeAt(0) - (d <= "९" ? 0x0966 : 0x0ae6)));
export const hasPhoneNumber = (text: string) => phone.test(asciiDigits(text));

const noPhone = "Remove the phone number. Case records must not identify the patient.";
const clean = (s: string) => s.replace(/\u0000/g, "").trim();

function textError(value: string, min: number, max: number, short: string) {
  if (value.length < min) return short;
  if (value.length > max) return `Keep this under ${max.toLocaleString("en-IN")} characters.`;
  return hasPhoneNumber(value) ? noPhone : undefined;
}

const withoutEmpty = <T>(errors: Errors<T>) => Object.fromEntries(Object.entries(errors).filter(([, v]) => v)) as Errors<T>;

export interface CaseValues { title: string; age: string; sex: string; chief_complaint: string; clinical_notes: string; consent: boolean }
export interface NewCase { title: string; patient_age_sex: string; chief_complaint: string; clinical_notes: string; consent_confirmed: true }

export function checkCase(v: CaseValues): Checked<CaseValues, NewCase> {
  const title = clean(v.title), chief_complaint = clean(v.chief_complaint), clinical_notes = clean(v.clinical_notes);
  const age = /^\s*\d{1,3}\s*$/.test(v.age) ? Number(v.age) : Number.NaN;
  const errors = withoutEmpty<CaseValues>({
    title: textError(title, 3, 120, "Enter a short title (at least 3 characters)."),
    age: age >= 0 && age <= 120 ? undefined : "Enter the age in whole years, 0 to 120.",
    sex: (sexes as readonly string[]).includes(v.sex) ? undefined : "Choose an option.",
    chief_complaint: textError(chief_complaint, 3, 300, "Enter the chief complaint."),
    clinical_notes: textError(clinical_notes, 0, 4000, ""),
    consent: v.consent ? undefined : "Confirm this before saving.",
  });
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { title, patient_age_sex: `${age} / ${v.sex}`, chief_complaint, clinical_notes, consent_confirmed: true } };
}

export function checkComment(body: string): { ok: true; value: string } | { ok: false; error: string } {
  const value = clean(body);
  const error = textError(value, 1, 2000, "Write a comment first.");
  return error ? { ok: false, error } : { ok: true, value };
}

export function checkCaption(caption: string): { ok: true; value: string } | { ok: false; error: string } {
  const value = clean(caption);
  const error = textError(value, 0, 200, "");
  return error ? { ok: false, error } : { ok: true, value };
}

/** Returns a message if the chosen file cannot be used, otherwise null. */
export function photoFileError(file: { type: string; size: number }): string | null {
  if (!isPhotoType(file.type)) return "Choose a JPEG, PNG or WebP photo.";
  if (file.size === 0) return "That file is empty.";
  return file.size > maxPhotoBytes ? "The photo must be 5 MB or smaller." : null;
}

/** The image type according to the first bytes of the file, whatever its name says. */
export function sniffPhotoType(b: Uint8Array): PhotoType | null {
  const at = (offset: number, values: number[]) => values.every((v, i) => b[offset + i] === v);
  if (at(0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  return at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50]) ? "image/webp" : null;
}

/** A random file name, so the original name (which may contain a patient's name) is never stored. */
export const photoPath = (caseId: string, type: PhotoType, id: string = crypto.randomUUID()) => `${caseId}/${id}.${photoTypes[type]}`;

export const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);

export const filterCases = <T extends Pick<ClinicalCase, "status" | "created_at">>(rows: T[], status: CaseStatus | "all") =>
  rows.filter((r) => status === "all" || r.status === status).sort((a, b) => b.created_at.localeCompare(a.created_at));
