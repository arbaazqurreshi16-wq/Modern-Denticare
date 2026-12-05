"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDate } from "@/lib/entries";
import { caseStatuses, checkCase, filterCases, sexes, type CaseStatus, type CaseValues, type ClinicalCase } from "@/lib/portal/cases";
import type { Errors } from "@/lib/portal/portal";
import { friendlyError } from "@/lib/supabase/errors";
import { DoctorGate } from "../portal/DoctorGate";
import { Alert, Field } from "../portal/Field";
import { useRows } from "../portal/useRows";
import { ButtonLink, buttonStyles } from "../ui";
import { PrivacyReminder } from "./PrivacyReminder";

const empty: CaseValues = { title: "", age: "", sex: "", chief_complaint: "", clinical_notes: "", consent: false };

function NewCaseForm({ client, onCancel }: { client: SupabaseClient; onCancel: () => void }) {
  const router = useRouter();
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Errors<CaseValues>>({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const bind = (key: Exclude<keyof CaseValues, "consent">) => ({ value: values[key], onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value })) });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const checked = checkCase(values);
    setErrors(checked.ok ? {} : checked.errors);
    setProblem(checked.ok ? "" : "Please check the highlighted fields.");
    if (!checked.ok) return;
    setBusy(true);
    try {
      const { data, error } = await client.from("clinical_cases").insert(checked.value).select("id").single();
      if (!error && data) return router.push(`/doctor/cases/${data.id}`);
      setProblem("The case was not saved. Check your access and try again.");
    } catch {
      setProblem(friendlyError("The case was not saved. Please try again."));
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} noValidate aria-label="New case" className="grid gap-4 rounded-2xl border-2 border-leaf bg-mint-50 p-5 sm:grid-cols-2">
      <div className="sm:col-span-2"><PrivacyReminder /></div>
      <div className="sm:col-span-2"><Field label="Case title" error={errors.title}>{(p) => <input {...p} {...bind("title")} maxLength={120} />}</Field></div>
      <Field label="Patient age (years)" error={errors.age}>{(p) => <input {...p} {...bind("age")} type="number" min={0} max={120} inputMode="numeric" />}</Field>
      <Field label="Patient sex" error={errors.sex}>{(p) => <select {...p} {...bind("sex")}><option value="">Choose</option>{sexes.map((s) => <option key={s}>{s}</option>)}</select>}</Field>
      <div className="sm:col-span-2"><Field label="Chief complaint" error={errors.chief_complaint}>{(p) => <input {...p} {...bind("chief_complaint")} maxLength={300} />}</Field></div>
      <div className="sm:col-span-2"><Field label="Clinical notes (optional)" error={errors.clinical_notes}>{(p) => <textarea {...p} {...bind("clinical_notes")} rows={6} maxLength={4000} />}</Field></div>
      <div className="sm:col-span-2">
        <label className="flex min-h-11 items-start gap-3 font-semibold">
          <input type="checkbox" checked={values.consent} onChange={(e) => setValues((v) => ({ ...v, consent: e.target.checked }))} aria-describedby={errors.consent ? "consent-error" : undefined} className="mt-1 size-5 accent-leaf" />
          The patient has agreed, and I’ve removed identifying details.
        </label>
        {errors.consent && <p id="consent-error" className="text-sm font-semibold text-red-800">{errors.consent}</p>}
      </div>
      <div className="sm:col-span-2"><Alert message={problem} /></div>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="submit" disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>{busy ? "Saving…" : "Save case"}</button>
        <button type="button" onClick={onCancel} className={buttonStyles.secondary}>Cancel</button>
      </div>
    </form>
  );
}

function Cases({ client }: { client: SupabaseClient }) {
  const { rows, error, load } = useRows<ClinicalCase>(client, "clinical_cases", "created_at");
  const [filter, setFilter] = useState<CaseStatus | "all">("open");
  const [adding, setAdding] = useState(false);
  const shown = filterCases(rows ?? [], filter);

  return (
    <div className="space-y-5">
      <ButtonLink href="/doctor" variant="secondary">Back to workspace</ButtonLink>
      <div role="group" aria-label="Case status" className="flex flex-wrap gap-2">
        {([...caseStatuses, "all"] as const).map((s) => <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)} className={`${filter === s ? buttonStyles.primary : buttonStyles.secondary} capitalize`}>{s}</button>)}
      </div>
      <div className="flex flex-wrap gap-2">
        {!adding && <button type="button" onClick={() => setAdding(true)} className={buttonStyles.primary}>New case</button>}
        <button type="button" onClick={load} className={buttonStyles.secondary}>Refresh</button>
      </div>
      {adding && <NewCaseForm client={client} onCancel={() => setAdding(false)} />}
      <Alert message={error} />
      {!rows ? !error && <p role="status">Loading cases…</p> : shown.length === 0 ? <p>No {filter === "all" ? "" : filter} cases yet.</p> : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {shown.map((c) => (
            <li key={c.id} className="rounded-2xl border border-mint-200 p-5">
              <p className="text-sm font-bold capitalize text-leaf">{c.status} · {c.patient_age_sex}</p>
              <h2 className="break-words text-xl font-bold"><Link href={`/doctor/cases/${c.id}`} className="inline-flex min-h-11 items-center underline">{c.title}</Link></h2>
              <p className="line-clamp-2 break-words">{c.chief_complaint}</p>
              <p className="mt-2 text-sm text-slate-body">{c.author_name} · {formatDate(c.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CaseList() {
  return <DoctorGate>{({ client }) => <Cases client={client} />}</DoctorGate>;
}
