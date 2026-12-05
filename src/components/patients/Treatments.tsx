"use client";

import { useCallback, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDate } from "@/lib/entries";
import { checkTreatment, filterTreatments, toothName, treatmentLabels, treatmentStatuses, type Treatment, type TreatmentStatus, type TreatmentValues } from "@/lib/portal/patients";
import type { Errors } from "@/lib/portal/portal";
import { friendlyError } from "@/lib/supabase/errors";
import { todayInClinic } from "./today";
import { Alert, Field } from "../portal/Field";
import { buttonStyles } from "../ui";
import { rows, useLoad } from "./useLoad";

const blank = (): TreatmentValues => ({ tooth_number: "", procedure_name: "", diagnosis: "", treatment_notes: "", status: "planned", visit_date: todayInClinic() });

export function Treatments({ client, patientId, userId, admin }: { client: SupabaseClient; patientId: string; userId: string; admin: boolean }) {
  const { data, error, setError, load } = useLoad(useCallback(() => rows<Treatment[]>(client.from("patient_treatments").select("*").eq("patient_id", patientId).order("visit_date", { ascending: false }).limit(500)), [client, patientId]));
  const [filter, setFilter] = useState<TreatmentStatus | "all">("all");
  const [values, setValues] = useState(blank);
  const [errors, setErrors] = useState<Errors<TreatmentValues>>({});
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const bind = (key: keyof TreatmentValues) => ({ value: values[key], onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value })) });

  async function change(run: () => PromiseLike<{ data: unknown; error: unknown }>) {
    try {
      const { data: changed, error: failure } = await run();
      if (failure || !(changed as unknown[] | null)?.length) { setError("That change was not saved. Check your access and try again."); return false; }
    } catch {
      setError(friendlyError("That change was not saved. Please try again."));
      return false;
    }
    load();
    return true;
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    const checked = checkTreatment(values);
    setErrors(checked.ok ? {} : checked.errors);
    if (!checked.ok) return;
    setBusy(true);
    if (await change(() => client.from("patient_treatments").insert({ patient_id: patientId, ...checked.value }).select("id"))) {
      setValues(blank());
      setAdding(false);
    }
    setBusy(false);
  }

  const shown = filterTreatments(data ?? [], filter);
  return (
    <section aria-labelledby="treatments-heading" className="space-y-4">
      <h2 id="treatments-heading" className="text-2xl font-bold">Treatment log</h2>
      <div role="group" aria-label="Treatment status" className="flex flex-wrap gap-2">
        {(["all", ...treatmentStatuses] as const).map((s) => <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)} className={filter === s ? buttonStyles.primary : buttonStyles.secondary}>{s === "all" ? "All" : treatmentLabels[s]}</button>)}
      </div>
      <div className="flex flex-wrap gap-2">
        {!adding && <button type="button" onClick={() => setAdding(true)} className={buttonStyles.primary}>Add treatment</button>}
        <button type="button" onClick={load} className={buttonStyles.secondary}>Refresh log</button>
      </div>
      {adding && (
        <form onSubmit={add} noValidate autoComplete="off" aria-label="Add treatment" className="grid gap-4 rounded-2xl bg-mint-50 p-5 sm:grid-cols-2">
          <Field label="Tooth (FDI number, empty for whole mouth)" error={errors.tooth_number}>{(p) => <input {...p} {...bind("tooth_number")} inputMode="numeric" maxLength={2} placeholder="36" />}</Field>
          <Field label="Procedure" error={errors.procedure_name}>{(p) => <input {...p} {...bind("procedure_name")} maxLength={120} />}</Field>
          <Field label="Visit date" error={errors.visit_date}>{(p) => <input {...p} {...bind("visit_date")} type="date" />}</Field>
          <Field label="Status" error={errors.status}>{(p) => <select {...p} {...bind("status")}>{treatmentStatuses.map((s) => <option key={s} value={s}>{treatmentLabels[s]}</option>)}</select>}</Field>
          <div className="sm:col-span-2"><Field label="Diagnosis (optional)" error={errors.diagnosis}>{(p) => <input {...p} {...bind("diagnosis")} maxLength={500} />}</Field></div>
          <div className="sm:col-span-2"><Field label="Treatment notes (optional)" error={errors.treatment_notes}>{(p) => <textarea {...p} {...bind("treatment_notes")} rows={4} maxLength={4000} />}</Field></div>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>{busy ? "Saving…" : "Save treatment"}</button>
            <button type="button" onClick={() => setAdding(false)} className={buttonStyles.secondary}>Cancel</button>
          </div>
        </form>
      )}
      <Alert message={error} />
      {!data ? !error && <p role="status">Loading treatments…</p> : shown.length === 0 ? <p>No treatments to show.</p> : (
        <ul className="space-y-3">
          {shown.map((t) => (
            <li key={t.id} className="rounded-2xl border border-mint-200 p-4">
              <p className="text-sm font-bold text-leaf">{formatDate(t.visit_date)} · {toothName(t.tooth_number)}</p>
              <h3 className="break-words text-lg font-bold">{t.procedure_name}</h3>
              {t.diagnosis && <p className="break-words"><strong>Diagnosis:</strong> {t.diagnosis}</p>}
              {t.treatment_notes && <p className="mt-1 whitespace-pre-wrap break-words">{t.treatment_notes}</p>}
              <p className="mt-2 text-sm text-slate-body">{treatmentLabels[t.status]} · {t.doctor_name}</p>
              <div className="mt-2 flex flex-wrap items-end gap-3">
                {(admin || t.doctor_id === userId) && (
                  <div className="w-56 max-w-full"><Field label={`Status of ${t.procedure_name}`}>{(p) => <select {...p} value={t.status} onChange={(e) => void change(() => client.from("patient_treatments").update({ status: e.target.value }).eq("id", t.id).select("id"))}>{treatmentStatuses.map((s) => <option key={s} value={s}>{treatmentLabels[s]}</option>)}</select>}</Field></div>
                )}
                {admin && <button type="button" aria-label={`Delete treatment ${t.procedure_name}`} onClick={() => { if (confirm("Delete this treatment entry? This cannot be undone.")) void change(() => client.from("patient_treatments").delete().eq("id", t.id).select("id")); }} className="min-h-11 font-semibold text-red-800 underline">Delete</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
