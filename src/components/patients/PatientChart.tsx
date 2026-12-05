"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDate } from "@/lib/entries";
import { xrayBucket, type AuditEntry, type Patient, type PatientDetails } from "@/lib/portal/patients";
import { friendlyError } from "@/lib/supabase/errors";
import { DoctorGate } from "../portal/DoctorGate";
import { Alert } from "../portal/Field";
import { ButtonLink, buttonStyles } from "../ui";
import { PatientForm } from "./PatientForm";
import { Treatments } from "./Treatments";
import { rows, useLoad } from "./useLoad";
import { Xrays } from "./Xrays";

const auditNames: Record<string, string> = { patients: "patient details", patient_treatments: "a treatment", patient_xrays: "an image" };
const auditActions: Record<string, string> = { insert: "added", update: "changed", delete: "deleted" };

function History({ client, patientId }: { client: SupabaseClient; patientId: string }) {
  const { data, error, load } = useLoad(useCallback(() => rows<AuditEntry[]>(client.from("patient_audit").select("*").eq("patient_id", patientId).order("at", { ascending: false }).limit(50)), [client, patientId]));
  return (
    <section aria-labelledby="history-heading" className="space-y-3">
      <h2 id="history-heading" className="text-2xl font-bold">Record history (admin)</h2>
      <p className="text-sm text-slate-body">The last 50 additions, changes and deletions. Viewing is not recorded.</p>
      <button type="button" onClick={load} className={buttonStyles.secondary}>Refresh history</button>
      <Alert message={error} />
      <ul className="space-y-1 text-sm">{(data ?? []).map((a) => <li key={a.id}>{new Date(a.at).toLocaleString("en-IN")} · {a.actor_name} {auditActions[a.action] ?? a.action} {auditNames[a.table_name] ?? a.table_name}</li>)}</ul>
    </section>
  );
}

function Chart({ client, id, userId, admin }: { client: SupabaseClient; id: string; userId: string; admin: boolean }) {
  const router = useRouter();
  const { data: patient, error, setError, load } = useLoad(useCallback(() => rows<Patient | null>(client.from("patients").select("*").eq("id", id).maybeSingle()), [client, id]));
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save(details: PatientDetails) {
    try {
      const { data, error: failure } = await client.from("patients").update(details).eq("id", id).select("id");
      if (failure || !data?.length) return "The changes were not saved. Check your access and try again.";
      setEditing(false);
      load();
      return "";
    } catch {
      return friendlyError("The changes were not saved. Please try again.");
    }
  }

  async function removePatient() {
    if (!confirm("Delete this patient with all treatments and images? This cannot be undone.")) return;
    setBusy(true);
    const failed = () => { setError(friendlyError("The patient was not deleted. Please try again.")); setBusy(false); };
    try {
      // Files are not removed by deleting database rows, so remove them first.
      const files = await rows<{ storage_path: string }[]>(client.from("patient_xrays").select("storage_path").eq("patient_id", id));
      if (files.length && (await client.storage.from(xrayBucket).remove(files.map((f) => f.storage_path))).error) return failed();
      const { data, error: failure } = await client.from("patients").delete().eq("id", id).select("id");
      if (failure || !data?.length) return failed();
      router.push("/doctor/patients");
    } catch {
      failed();
    }
  }

  return (
    <div className="space-y-10">
      <ButtonLink href="/doctor/patients" variant="secondary">All patients</ButtonLink>
      <Alert message={error} />
      {patient === undefined && !error && <p role="status">Loading patient…</p>}
      {patient === null && <p>This patient record was not found. It may have been deleted.</p>}
      {patient && (
        <>
          <section aria-labelledby="patient-heading" className="space-y-4">
            <p className="text-sm font-bold text-leaf">{patient.patient_code} · {patient.clinic_branch}</p>
            <h2 id="patient-heading" className="break-words text-3xl font-bold">{patient.full_name}</h2>
            <div role="group" aria-label="Medical alerts" className="space-y-2">
              {patient.allergies
                ? <p className="whitespace-pre-wrap break-words rounded-xl border-2 border-red-700 bg-red-50 p-4 font-bold text-red-800">Allergy alert: {patient.allergies}</p>
                : <p className="rounded-xl border border-mint-200 p-4">No allergies recorded. Confirm with the patient.</p>}
              {patient.medical_history && <p className="whitespace-pre-wrap break-words rounded-xl border-2 border-amber-600 bg-amber-50 p-4"><strong>Medical history:</strong> {patient.medical_history}</p>}
            </div>
            <dl className="grid gap-3 sm:grid-cols-4">
              {([["Age (as recorded)", `${patient.age} years`], ["Sex", patient.sex], ["Blood group", patient.blood_group || "Unknown"], ["Registered", formatDate(patient.created_at)]] as const).map(([term, value]) => <div key={term} className="rounded-xl bg-mint-50 p-3"><dt className="text-sm text-slate-body">{term}</dt><dd className="font-bold">{value}</dd></div>)}
            </dl>
            <p><a href={`tel:${patient.phone}`} className="inline-flex min-h-11 items-center font-semibold text-leaf underline">Call {patient.phone}</a></p>
            <div className="flex flex-wrap gap-2">
              {!editing && <button type="button" onClick={() => setEditing(true)} className={buttonStyles.secondary}>Edit details</button>}
              {admin && <button type="button" disabled={busy} onClick={() => void removePatient()} className="min-h-11 px-3 font-semibold text-red-800 underline">Delete patient</button>}
            </div>
            {editing && <PatientForm patient={patient} onSave={save} onCancel={() => setEditing(false)} />}
          </section>
          <Treatments client={client} patientId={id} userId={userId} admin={admin} />
          <Xrays client={client} patientId={id} userId={userId} admin={admin} />
          {admin && <History client={client} patientId={id} />}
        </>
      )}
    </div>
  );
}

export function PatientChart({ id }: { id: string }) {
  return <DoctorGate>{({ client, user, admin }) => <Chart key={id} client={client} id={id} userId={user.id} admin={admin} />}</DoctorGate>;
}
