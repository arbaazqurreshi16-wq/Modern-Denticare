"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { searchLimit, searchText, type Patient, type PatientDetails } from "@/lib/portal/patients";
import { friendlyError } from "@/lib/supabase/errors";
import { DoctorGate } from "../portal/DoctorGate";
import { Alert, Field } from "../portal/Field";
import { buttonStyles } from "../ui";
import { branches, PatientForm } from "./PatientForm";
import { rows, useLoad } from "./useLoad";

function Directory({ client }: { client: SupabaseClient }) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [branch, setBranch] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchText(typed)), 300);
    return () => clearTimeout(timer);
  }, [typed]);

  const { data, error, load } = useLoad(useCallback(() => rows<Patient[]>(client.rpc("search_patients", { p_query: query, p_branch: branch })), [client, query, branch]));

  async function register(details: PatientDetails) {
    try {
      const { data: saved, error: failure } = await client.from("patients").insert({ ...details, consent_confirmed: true }).select("id").single();
      if (failure || !saved) return "The patient was not saved. Check your access and try again.";
      router.push(`/doctor/patients/${saved.id}`);
      return "";
    } catch {
      return friendlyError("The patient was not saved. Please try again.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Search by name, phone or patient code">{(p) => <input {...p} type="search" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={80} autoComplete="off" />}</Field>
        <Field label="Clinic branch">{(p) => <select {...p} value={branch} onChange={(e) => setBranch(e.target.value)}><option value="">All branches</option>{branches.map((b) => <option key={b}>{b}</option>)}</select>}</Field>
      </div>
      <div className="flex flex-wrap gap-2">
        {!adding && <button type="button" onClick={() => setAdding(true)} className={buttonStyles.primary}>Register patient</button>}
        <button type="button" onClick={load} className={buttonStyles.secondary}>Refresh</button>
      </div>
      {adding && <PatientForm onSave={register} onCancel={() => setAdding(false)} />}
      <Alert message={error} />
      {!data ? !error && <p role="status">Loading patients…</p> : data.length === 0 ? <p role="status">No patients match.</p> : (
        <>
          <p role="status" className="text-sm text-slate-body">{data.length > searchLimit ? `Showing the ${searchLimit} most recently updated. Search to narrow the list.` : `${data.length} shown`}</p>
          <ul className="grid gap-4 lg:grid-cols-2">
            {data.slice(0, searchLimit).map((p) => (
              <li key={p.id} className="rounded-2xl border border-mint-200 p-5">
                <p className="text-sm font-bold text-leaf">{p.patient_code} · {p.clinic_branch}</p>
                <h2 className="break-words text-xl font-bold"><Link href={`/doctor/patients/${p.id}`} prefetch={false} className="inline-flex min-h-11 items-center underline">{p.full_name}</Link></h2>
                <p>{p.age} years · {p.sex} · {p.phone}</p>
                {p.allergies && <p className="mt-2 inline-block rounded-full border-2 border-red-700 bg-red-50 px-3 py-1 text-sm font-bold text-red-800">Allergy alert</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function PatientDirectory() {
  return <DoctorGate>{({ client }) => <Directory client={client} />}</DoctorGate>;
}
