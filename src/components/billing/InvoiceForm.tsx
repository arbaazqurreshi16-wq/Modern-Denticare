"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { taxDetails } from "@/data/clinic";
import { blankLine, checkInvoice, checkLine, formatMoney, invoiceTotals, maxLines, methodLabels, paymentMethods, readMoney, type InvoiceErrors, type InvoiceValues, type LineValues, type NewInvoice } from "@/lib/portal/billing";
import { searchText, type Patient } from "@/lib/portal/patients";
import { friendlyError } from "@/lib/supabase/errors";
import { branches } from "../patients/PatientForm";
import { todayInClinic } from "../patients/today";
import { Alert, Field } from "../portal/Field";
import { buttonStyles } from "../ui";

const blank = (): InvoiceValues => ({ patient_id: null, patient_name: "", patient_phone: "", clinic_branch: branches[0], lines: [blankLine()], tax_rate: "", issued_date: todayInClinic(), notes: "", paid_now: "", paid_method: "cash" });

function PatientPicker({ client, onPick }: { client: SupabaseClient; onPick: (p: Patient) => void }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Patient[] | null>(null);
  const [problem, setProblem] = useState("");

  async function find() {
    if (query.trim().length < 2) return setProblem("Type at least 2 characters.");
    setProblem("");
    try {
      const { data, error } = await client.rpc("search_patients", { p_query: searchText(query), p_branch: "" });
      if (error) return setProblem("Could not search patients.");
      setFound((data as Patient[]).slice(0, 5));
    } catch {
      setProblem(friendlyError("Could not search patients."));
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-56 flex-1"><Field label="Find a patient record (optional)" error={problem}>{(p) => <input {...p} type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void find(); } }} maxLength={80} autoComplete="off" />}</Field></div>
        <button type="button" onClick={() => void find()} className={buttonStyles.secondary}>Find patient</button>
      </div>
      {found && (found.length === 0 ? <p role="status">No patient matches.</p> : (
        <ul className="space-y-1">{found.map((p) => <li key={p.id}><button type="button" onClick={() => { onPick(p); setFound(null); setQuery(""); }} className="min-h-11 text-left font-semibold text-leaf underline">Use {p.full_name} ({p.patient_code})</button></li>)}</ul>
      ))}
    </div>
  );
}

/** `onSave` returns an error message, or "". */
export function InvoiceForm({ client, onSave, onCancel }: { client: SupabaseClient; onSave: (invoice: NewInvoice, paidNow: number, method: string) => Promise<string>; onCancel: () => void }) {
  const [values, setValues] = useState(blank);
  const [errors, setErrors] = useState<InvoiceErrors>({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  type Key = "patient_name" | "patient_phone" | "clinic_branch" | "tax_rate" | "issued_date" | "notes" | "paid_now" | "paid_method";
  const bind = (key: Key) => ({ value: values[key], onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value })) });
  const bindLine = (index: number, key: keyof LineValues) => ({ value: values.lines[index][key], onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, lines: v.lines.map((l, i) => (i === index ? { ...l, [key]: e.target.value } : l)) })) });

  const ready = values.lines.map(checkLine).flatMap((l) => (l.ok ? [l.value] : []));
  const rate = Number(values.tax_rate) > 0 && taxDetails.gstin ? Number(values.tax_rate) : 0;
  const totals = invoiceTotals(ready, rate);
  const balance = totals.total_amount - (readMoney(values.paid_now) ?? 0);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const checked = checkInvoice(values, { today: todayInClinic(), gstin: taxDetails.gstin });
    setErrors(checked.ok ? {} : checked.errors);
    setProblem(checked.ok ? "" : "Please check the highlighted fields.");
    if (!checked.ok) return;
    setBusy(true);
    const failed = await onSave(checked.value, checked.paidNow, values.paid_method);
    setProblem(failed);
    setBusy(false);
  }

  return (
    <form onSubmit={submit} noValidate autoComplete="off" aria-label="New invoice" className="space-y-5 rounded-2xl border-2 border-leaf bg-mint-50 p-5">
      <PatientPicker client={client} onPick={(p) => setValues((v) => ({ ...v, patient_id: p.id, patient_name: p.full_name, patient_phone: p.phone, clinic_branch: p.clinic_branch }))} />
      {values.patient_id && <p role="status" className="font-semibold">Linked to a patient record. <button type="button" onClick={() => setValues((v) => ({ ...v, patient_id: null }))} className="min-h-11 text-leaf underline">Remove link</button></p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Patient name" error={errors.patient_name}>{(p) => <input {...p} {...bind("patient_name")} maxLength={80} />}</Field>
        <Field label="Patient phone (optional)" error={errors.patient_phone}>{(p) => <input {...p} {...bind("patient_phone")} type="tel" maxLength={24} />}</Field>
        <Field label="Clinic branch" error={errors.clinic_branch}>{(p) => <select {...p} {...bind("clinic_branch")}>{[...new Set([...branches, values.clinic_branch])].map((b) => <option key={b}>{b}</option>)}</select>}</Field>
        <Field label="Bill date" error={errors.issued_date}>{(p) => <input {...p} {...bind("issued_date")} type="date" max={todayInClinic()} />}</Field>
      </div>
      <Alert message={errors.lines ?? ""} />
      <ol className="space-y-3">
        {values.lines.map((line, i) => {
          const e = errors.lineErrors?.[i] ?? {};
          const checked = checkLine(line);
          return (
            <li key={i}>
              <fieldset className="grid gap-3 rounded-xl border border-mint-200 bg-white p-4 sm:grid-cols-6">
                <legend className="px-1 font-bold">Line {i + 1}</legend>
                <div className="sm:col-span-4"><Field label="Treatment or item" error={e.description}>{(p) => <input {...p} {...bindLine(i, "description")} maxLength={200} />}</Field></div>
                <div className="sm:col-span-2"><Field label="Tooth (optional)" error={e.tooth_number}>{(p) => <input {...p} {...bindLine(i, "tooth_number")} inputMode="numeric" maxLength={2} />}</Field></div>
                <div className="sm:col-span-2"><Field label="Quantity" error={e.qty}>{(p) => <input {...p} {...bindLine(i, "qty")} inputMode="numeric" maxLength={3} />}</Field></div>
                <div className="sm:col-span-2"><Field label="Unit price (₹)" error={e.unit_price}>{(p) => <input {...p} {...bindLine(i, "unit_price")} inputMode="decimal" maxLength={12} />}</Field></div>
                <div className="sm:col-span-2"><Field label="Discount (₹)" error={e.discount}>{(p) => <input {...p} {...bindLine(i, "discount")} inputMode="decimal" maxLength={12} />}</Field></div>
                <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-6">
                  <p>Line amount: <strong>{checked.ok ? formatMoney(checked.value.qty * checked.value.unit_price - checked.value.discount) : "—"}</strong></p>
                  {values.lines.length > 1 && <button type="button" onClick={() => { setValues((v) => ({ ...v, lines: v.lines.filter((_, n) => n !== i) })); setErrors((x) => ({ ...x, lineErrors: undefined })); }} className="min-h-11 font-semibold text-red-800 underline">Remove line {i + 1}</button>}
                </div>
              </fieldset>
            </li>
          );
        })}
      </ol>
      {values.lines.length < maxLines && <button type="button" onClick={() => setValues((v) => ({ ...v, lines: [...v.lines, blankLine()] }))} className={buttonStyles.secondary}>Add line</button>}
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <Field label="Tax rate (%)" error={errors.tax_rate}>{(p) => <input {...p} {...bind("tax_rate")} inputMode="decimal" maxLength={5} placeholder="0" disabled={!taxDetails.gstin} />}</Field>
          {!taxDetails.gstin && <p className="mt-1 text-sm text-slate-body">Tax is off: no GSTIN is set for the clinic.</p>}
        </div>
        <Field label="Amount received now (₹, optional)" error={errors.paid_now}>{(p) => <input {...p} {...bind("paid_now")} inputMode="decimal" maxLength={12} />}</Field>
        <Field label="Payment method" error={errors.paid_method}>{(p) => <select {...p} {...bind("paid_method")}>{paymentMethods.map((m) => <option key={m} value={m}>{methodLabels[m]}</option>)}</select>}</Field>
      </div>
      <Field label="Notes on the bill (optional)" error={errors.notes}>{(p) => <textarea {...p} {...bind("notes")} rows={2} maxLength={1000} />}</Field>
      <dl aria-label="Bill totals" className="ml-auto grid max-w-sm grid-cols-2 gap-1 rounded-xl bg-white p-4 text-right">
        <dt className="text-left">Subtotal</dt><dd>{formatMoney(totals.subtotal)}</dd>
        <dt className="text-left">Discount</dt><dd>{formatMoney(totals.discount_total)}</dd>
        <dt className="text-left">Tax</dt><dd>{formatMoney(totals.tax_amount)}</dd>
        <dt className="text-left font-bold">Total</dt><dd className="font-bold">{formatMoney(totals.total_amount)}</dd>
        <dt className="text-left">Balance due</dt><dd>{formatMoney(balance)}</dd>
      </dl>
      <p className="text-sm text-slate-body">Check the bill before saving: invoices cannot be edited, only voided and reissued.</p>
      <Alert message={problem} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>{busy ? "Saving…" : "Save invoice"}</button>
        <button type="button" onClick={onCancel} className={buttonStyles.secondary}>Cancel</button>
      </div>
    </form>
  );
}
