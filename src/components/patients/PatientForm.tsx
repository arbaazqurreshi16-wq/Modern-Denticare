"use client";

import { useState, type FormEvent } from "react";
import { locations } from "@/data/clinic";
import { sexes } from "@/lib/portal/cases";
import { bloodGroups, checkPatient, type Patient, type PatientDetails, type PatientValues } from "@/lib/portal/patients";
import type { Errors } from "@/lib/portal/portal";
import { Alert, Field } from "../portal/Field";
import { buttonStyles } from "../ui";

export const branches = locations.map((l) => l.name);

const blank: PatientValues = { full_name: "", phone: "", age: "", sex: "", blood_group: "", clinic_branch: branches[0], allergies: "", medical_history: "", consent: false };

/** Registers a new patient (with consent), or edits an existing one. `onSave` returns an error message, or "". */
export function PatientForm({ patient, onSave, onCancel }: { patient?: Patient; onSave: (details: PatientDetails) => Promise<string>; onCancel: () => void }) {
  const [values, setValues] = useState<PatientValues>(patient ? { ...patient, age: String(patient.age), consent: true } : blank);
  const [errors, setErrors] = useState<Errors<PatientValues>>({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const bind = (key: Exclude<keyof PatientValues, "consent">) => ({ value: values[key], onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value })) });
  const branchOptions = patient && !branches.includes(patient.clinic_branch) ? [...branches, patient.clinic_branch] : branches;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const checked = checkPatient(values, !patient);
    setErrors(checked.ok ? {} : checked.errors);
    setProblem(checked.ok ? "" : "Please check the highlighted fields.");
    if (!checked.ok) return;
    setBusy(true);
    const failed = await onSave(checked.value);
    setProblem(failed);
    setBusy(false);
  }

  return (
    <form onSubmit={submit} noValidate autoComplete="off" aria-label={patient ? "Edit patient" : "Register patient"} className="grid gap-4 rounded-2xl border-2 border-leaf bg-mint-50 p-5 sm:grid-cols-2 lg:grid-cols-3">
      <Field label="Full name" error={errors.full_name}>{(p) => <input {...p} {...bind("full_name")} maxLength={80} />}</Field>
      <Field label="Phone" error={errors.phone}>{(p) => <input {...p} {...bind("phone")} type="tel" maxLength={24} />}</Field>
      <Field label="Age (years)" error={errors.age}>{(p) => <input {...p} {...bind("age")} type="number" min={0} max={120} inputMode="numeric" />}</Field>
      <Field label="Sex" error={errors.sex}>{(p) => <select {...p} {...bind("sex")}><option value="">Choose</option>{sexes.map((s) => <option key={s}>{s}</option>)}</select>}</Field>
      <Field label="Blood group" error={errors.blood_group}>{(p) => <select {...p} {...bind("blood_group")}><option value="">Unknown</option>{bloodGroups.map((g) => <option key={g}>{g}</option>)}</select>}</Field>
      <Field label="Clinic branch" error={errors.clinic_branch}>{(p) => <select {...p} {...bind("clinic_branch")}>{branchOptions.map((b) => <option key={b}>{b}</option>)}</select>}</Field>
      <div className="sm:col-span-2 lg:col-span-3"><Field label="Allergies (optional)" error={errors.allergies}>{(p) => <input {...p} {...bind("allergies")} maxLength={500} />}</Field></div>
      <div className="sm:col-span-2 lg:col-span-3"><Field label="Medical history and medicines (optional)" error={errors.medical_history}>{(p) => <textarea {...p} {...bind("medical_history")} rows={4} maxLength={4000} />}</Field></div>
      {!patient && (
        <div className="sm:col-span-2 lg:col-span-3">
          <label className="flex min-h-11 items-start gap-3 font-semibold">
            <input type="checkbox" checked={values.consent} onChange={(e) => setValues((v) => ({ ...v, consent: e.target.checked }))} aria-describedby={errors.consent ? "patient-consent-error" : undefined} className="mt-1 size-5 accent-leaf" />
            Patient consent to keep this record has been recorded.
          </label>
          {errors.consent && <p id="patient-consent-error" className="text-sm font-semibold text-red-800">{errors.consent}</p>}
        </div>
      )}
      <div className="sm:col-span-2 lg:col-span-3"><Alert message={problem} /></div>
      <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3">
        <button type="submit" disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>{busy ? "Saving…" : "Save patient"}</button>
        <button type="button" onClick={onCancel} className={buttonStyles.secondary}>Cancel</button>
      </div>
    </form>
  );
}
