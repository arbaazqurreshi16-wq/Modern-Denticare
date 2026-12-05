/**
 * Types, validation, patient codes, search and filtering for patient records. Pure functions.
 * supabase/schema.sql enforces the same limits and generates the codes.
 */
import { photoTypes, sexes, isPhotoType } from "./cases";
import { cleanPhone, isPhone, type Checked, type Errors } from "./portal";

export const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export const treatmentStatuses = ["planned", "in_progress", "completed"] as const;
export type TreatmentStatus = (typeof treatmentStatuses)[number];
export const treatmentLabels: Record<TreatmentStatus, string> = { planned: "Planned", in_progress: "In progress", completed: "Completed" };
export const modalities = ["rvg", "opg", "cbct", "intraoral", "other"] as const;
export type Modality = (typeof modalities)[number];
export const modalityLabels: Record<Modality, string> = { rvg: "RVG", opg: "OPG", cbct: "CBCT image", intraoral: "Intraoral photo", other: "Other" };

export const xrayBucket = "clinical-xray-vault";
export const maxXrayBytes = 10 * 1024 * 1024;
export const searchLimit = 50;

export interface Patient { id: string; patient_code: string; full_name: string; phone: string; age: number; sex: string; blood_group: string; clinic_branch: string; allergies: string; medical_history: string; created_at: string; updated_at: string }
export interface Treatment { id: string; patient_id: string; doctor_id: string | null; doctor_name: string; tooth_number: string; procedure_name: string; diagnosis: string; treatment_notes: string; status: TreatmentStatus; visit_date: string; created_at: string }
export interface Xray { id: string; patient_id: string; storage_path: string; modality: Modality; tooth_region: string; notes: string; taken_on: string; uploaded_by: string | null; created_at: string }
export interface AuditEntry { id: number; table_name: string; action: string; actor_name: string; at: string }

/* ---------- Patient codes ---------- */

/** The same format the database generates: MD-<year>-<number, at least 4 digits>. */
export function formatPatientCode(year: number, number: number) {
  if (!Number.isInteger(year) || year < 2000 || year > 9999 || !Number.isInteger(number) || number < 1) throw new RangeError("Invalid patient code parts");
  return `MD-${year}-${String(number).padStart(4, "0")}`;
}

/** Reads a typed code such as "md 2026 7" or "MD-2026-0007". Null if it is not a code. */
export function readPatientCode(value: string): string | null {
  const match = /^\s*md[\s-]*(20\d{2})[\s-]+(\d{1,9})\s*$/i.exec(value);
  return match && Number(match[2]) > 0 ? formatPatientCode(Number(match[1]), Number(match[2])) : null;
}

/* ---------- Search and filtering ---------- */

/** Tidies directory search text: completes a typed patient code and strips what cannot match. */
export function searchText(value: string) {
  const text = value.replace(/\u0000/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
  return readPatientCode(text) ?? text;
}

export const filterTreatments = <T extends Pick<Treatment, "status" | "tooth_number" | "visit_date" | "created_at">>(rows: T[], status: TreatmentStatus | "all", tooth = "") =>
  rows.filter((r) => (status === "all" || r.status === status) && (!tooth.trim() || r.tooth_number === tooth.trim()))
    .sort((a, b) => b.visit_date.localeCompare(a.visit_date) || b.created_at.localeCompare(a.created_at));

export const filterXrays = <T extends Pick<Xray, "modality" | "taken_on" | "created_at">>(rows: T[], modality: Modality | "all") =>
  rows.filter((r) => modality === "all" || r.modality === modality)
    .sort((a, b) => b.taken_on.localeCompare(a.taken_on) || b.created_at.localeCompare(a.created_at));

/* ---------- Teeth (FDI two-digit notation) ---------- */

export const isFdiTooth = (value: string) => /^([1-4][1-8]|[5-8][1-5])$/.test(value);

export function toothName(code: string) {
  if (!isFdiTooth(code)) return "Whole mouth";
  const quadrant = Number(code[0]);
  const side = ["upper right", "upper left", "lower left", "lower right"][(quadrant - 1) % 4];
  return `Tooth ${code} (${side}${quadrant > 4 ? ", primary" : ""})`;
}

/* ---------- Validation ---------- */

const clean = (s: string) => s.replace(/\u0000/g, "").trim();
const between = (s: string, min: number, max: number) => s.length >= min && s.length <= max;
const done = <V, C>(errors: Errors<V>, value: C): Checked<V, C> => (Object.keys(errors).length ? { ok: false, errors } : { ok: true, value });

/** A real calendar date (YYYY-MM-DD) from 1950 on. */
export function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1950-01-01" || value > "2100-12-31") return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export interface PatientValues { full_name: string; phone: string; age: string; sex: string; blood_group: string; clinic_branch: string; allergies: string; medical_history: string; consent: boolean }
export type PatientDetails = Pick<Patient, "full_name" | "phone" | "age" | "sex" | "blood_group" | "clinic_branch" | "allergies" | "medical_history">;

export function checkPatient(v: PatientValues, needsConsent: boolean): Checked<PatientValues, PatientDetails> {
  const value = {
    full_name: clean(v.full_name), phone: cleanPhone(v.phone), age: /^\s*\d{1,3}\s*$/.test(v.age) ? Number(v.age) : Number.NaN, sex: v.sex,
    blood_group: v.blood_group, clinic_branch: clean(v.clinic_branch), allergies: clean(v.allergies), medical_history: clean(v.medical_history),
  };
  const errors: Errors<PatientValues> = {};
  if (!between(value.full_name, 2, 80)) errors.full_name = "Enter the patient’s name (2 to 80 letters).";
  if (!isPhone(value.phone)) errors.phone = "Enter a phone number with 6 to 15 digits.";
  if (!(value.age >= 0 && value.age <= 120)) errors.age = "Enter the age in whole years, 0 to 120.";
  if (!(sexes as readonly string[]).includes(value.sex)) errors.sex = "Choose an option.";
  if (value.blood_group && !(bloodGroups as readonly string[]).includes(value.blood_group)) errors.blood_group = "Choose a blood group, or leave it unknown.";
  if (!between(value.clinic_branch, 2, 60)) errors.clinic_branch = "Choose a clinic branch.";
  if (value.allergies.length > 500) errors.allergies = "Keep this under 500 characters.";
  if (value.medical_history.length > 4000) errors.medical_history = "Keep this under 4,000 characters.";
  if (needsConsent && !v.consent) errors.consent = "Record the patient’s consent before saving.";
  return done(errors, value);
}

export interface TreatmentValues { tooth_number: string; procedure_name: string; diagnosis: string; treatment_notes: string; status: string; visit_date: string }
export type NewTreatment = Omit<TreatmentValues, "status"> & { status: TreatmentStatus };

export function checkTreatment(v: TreatmentValues): Checked<TreatmentValues, NewTreatment> {
  const value = { tooth_number: v.tooth_number.trim(), procedure_name: clean(v.procedure_name), diagnosis: clean(v.diagnosis), treatment_notes: clean(v.treatment_notes), status: v.status as TreatmentStatus, visit_date: v.visit_date };
  const errors: Errors<TreatmentValues> = {};
  if (value.tooth_number && !isFdiTooth(value.tooth_number)) errors.tooth_number = "Use an FDI number (11–48, or 51–85 for primary teeth), or leave it empty.";
  if (!between(value.procedure_name, 2, 120)) errors.procedure_name = "Enter the procedure.";
  if (value.diagnosis.length > 500) errors.diagnosis = "Keep this under 500 characters.";
  if (value.treatment_notes.length > 4000) errors.treatment_notes = "Keep this under 4,000 characters.";
  if (!treatmentStatuses.includes(value.status)) errors.status = "Choose a status.";
  if (!isDate(value.visit_date)) errors.visit_date = "Enter the visit date.";
  return done(errors, value);
}

export interface XrayValues { modality: string; tooth_region: string; notes: string; taken_on: string }
export type XrayDetails = Omit<XrayValues, "modality"> & { modality: Modality };

export function checkXray(v: XrayValues, today: string): Checked<XrayValues, XrayDetails> {
  const value = { modality: v.modality as Modality, tooth_region: clean(v.tooth_region), notes: clean(v.notes), taken_on: v.taken_on };
  const errors: Errors<XrayValues> = {};
  if (!modalities.includes(value.modality)) errors.modality = "Choose the image type.";
  if (value.tooth_region.length > 60) errors.tooth_region = "Keep this under 60 characters.";
  if (value.notes.length > 500) errors.notes = "Keep this under 500 characters.";
  if (!isDate(value.taken_on) || value.taken_on > today) errors.taken_on = "Enter the date taken. It cannot be in the future.";
  return done(errors, value);
}

/* ---------- X-ray files ---------- */

/** Returns a message if the chosen file cannot be used, otherwise null. */
export function xrayFileError(file: { type: string; size: number; name?: string }): string | null {
  if (/\.(dcm|dicom)$/i.test(file.name ?? "") || file.type === "application/dicom") return "DICOM files are not supported. Export the image as JPEG or PNG.";
  if (!isPhotoType(file.type)) return `Choose a ${Object.values(photoTypes).join(", ").toUpperCase()} image.`;
  if (file.size === 0) return "That file is empty.";
  return file.size > maxXrayBytes ? "The image must be 10 MB or smaller." : null;
}

/** Radiographs are stored exactly as exported, to keep diagnostic detail. Camera photos are redrawn. */
export const keepsOriginal = (modality: Modality) => modality === "rvg" || modality === "opg" || modality === "cbct";
