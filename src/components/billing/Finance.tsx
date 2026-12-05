"use client";

import { useCallback, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDate } from "@/lib/entries";
import { formatMoney, methodLabels, paymentMethods } from "@/lib/portal/billing";
import { categoriesFor, categoryNames, checkEntry, entryTypes, filterRows, formatMargin, isMonth, ledgerCategories, ledgerCsv, monthRange, paymentRow, summariseMonth, type Category, type EntryType, type EntryValues, type LedgerEntry, type PaymentWithInvoice, type Row } from "@/lib/portal/finance";
import type { Errors } from "@/lib/portal/portal";
import { friendlyError } from "@/lib/supabase/errors";
import { branches } from "../patients/PatientForm";
import { todayInClinic } from "../patients/today";
import { rows, useLoad } from "../patients/useLoad";
import { DoctorGate } from "../portal/DoctorGate";
import { Alert, Field } from "../portal/Field";
import { buttonStyles } from "../ui";

const page = 1000;

/** Reads every row of the month. A single request is capped, and a cut-off total would be wrong. */
async function readAll<T>(query: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>) {
  const all: T[] = [];
  for (let from = 0; ; from += page) {
    const next = await rows<T[]>(query(from, from + page - 1));
    all.push(...next);
    if (next.length < page) return all;
  }
}

const blank = (): EntryValues => ({ entry_type: "expense", category: "", clinic_branch: branches[0], title: "", vendor_or_source: "", reference_number: "", amount: "", payment_method: "cash", entry_date: todayInClinic(), notes: "" });

function EntryForm({ onSave }: { onSave: (values: EntryValues) => Promise<Errors<EntryValues> | null> }) {
  const [values, setValues] = useState(blank);
  const [errors, setErrors] = useState<Errors<EntryValues>>({});
  const [busy, setBusy] = useState(false);
  const bind = (key: keyof EntryValues) => ({ value: values[key], onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value, ...(key === "entry_type" ? { category: "" } : {}) })) });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const failed = await onSave(values);
    setErrors(failed ?? {});
    if (!failed) setValues(blank());
    setBusy(false);
  }

  return (
    <form onSubmit={submit} noValidate autoComplete="off" aria-label="Add ledger entry" className="grid gap-4 rounded-2xl bg-mint-50 p-5 sm:grid-cols-2 lg:grid-cols-3">
      <h2 className="text-xl font-bold sm:col-span-2 lg:col-span-3">Add an entry</h2>
      <Field label="Type" error={errors.entry_type}>{(p) => <select {...p} {...bind("entry_type")}><option value="expense">Expense</option><option value="income">Income (not from an invoice)</option></select>}</Field>
      <Field label="Category" error={errors.category}>{(p) => <select {...p} {...bind("category")}><option value="">Choose</option>{categoriesFor(values.entry_type as EntryType).map((c) => <option key={c} value={c}>{categoryNames[c]}</option>)}</select>}</Field>
      <Field label="Branch" error={errors.clinic_branch}>{(p) => <select {...p} {...bind("clinic_branch")}>{branches.map((b) => <option key={b}>{b}</option>)}</select>}</Field>
      <Field label="Title" error={errors.title}>{(p) => <input {...p} {...bind("title")} maxLength={120} />}</Field>
      <Field label="Amount (₹)" error={errors.amount}>{(p) => <input {...p} {...bind("amount")} inputMode="decimal" maxLength={14} />}</Field>
      <Field label="Date" error={errors.entry_date}>{(p) => <input {...p} {...bind("entry_date")} type="date" max={todayInClinic()} />}</Field>
      <Field label="Payment method" error={errors.payment_method}>{(p) => <select {...p} {...bind("payment_method")}>{paymentMethods.map((m) => <option key={m} value={m}>{methodLabels[m]}</option>)}</select>}</Field>
      <Field label="Vendor or source (optional)" error={errors.vendor_or_source}>{(p) => <input {...p} {...bind("vendor_or_source")} maxLength={120} />}</Field>
      <Field label="Reference number (optional)" error={errors.reference_number}>{(p) => <input {...p} {...bind("reference_number")} maxLength={60} />}</Field>
      <div className="sm:col-span-2 lg:col-span-3"><Field label="Notes (optional)" error={errors.notes}>{(p) => <input {...p} {...bind("notes")} maxLength={1000} />}</Field></div>
      <div><button type="submit" disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>{busy ? "Saving…" : "Add entry"}</button></div>
    </form>
  );
}

function Breakdown({ title, items, total }: { title: string; items: { category: Category; amount: number }[]; total: number }) {
  return (
    <section aria-label={title} className="rounded-2xl border border-mint-200 p-5">
      <h2 className="text-xl font-bold">{title}</h2>
      {items.length === 0 ? <p className="mt-2">No data</p> : (
        <ul className="mt-3 space-y-3">
          {items.map((i) => (
            <li key={i.category}>
              <p className="flex flex-wrap justify-between gap-2"><span>{categoryNames[i.category]}</span><strong>{formatMoney(i.amount)}</strong></p>
              <div aria-hidden className="mt-1 h-2 rounded-full bg-mint-100"><div className="h-2 rounded-full bg-leaf" style={{ width: `${total > 0 ? Math.min(100, Math.max(0, (i.amount / total) * 100)) : 0}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Month({ client, month, branch }: { client: SupabaseClient; month: string; branch: string }) {
  const { data, error, setError, load } = useLoad(useCallback(async () => {
    const { from, before } = monthRange(month);
    const [entries, payments] = await Promise.all([
      readAll<LedgerEntry>((a, b) => client.from("clinic_ledger_entries").select("*").gte("entry_date", from).lt("entry_date", before).order("id").range(a, b)),
      readAll<PaymentWithInvoice>((a, b) => client.from("clinic_invoice_payments").select("*, clinic_invoices!inner(invoice_number, clinic_branch)").gte("paid_on", from).lt("paid_on", before).order("id").range(a, b)),
    ]);
    return [...entries.map((e): Row => ({ ...e, amount: Number(e.amount), source: "manual" })), ...payments.map((p) => paymentRow({ ...p, amount: Number(p.amount) }))];
  }, [client, month]));
  const [type, setType] = useState<EntryType | "all">("all");
  const [category, setCategory] = useState<Category | "all">("all");
  const [search, setSearch] = useState("");

  async function add(values: EntryValues) {
    const checked = checkEntry(values, todayInClinic());
    if (!checked.ok) return checked.errors;
    try {
      const { error: failure } = await client.from("clinic_ledger_entries").insert(checked.value).select("id");
      if (failure) { setError("The entry was not saved. Check your access and try again."); return {}; }
    } catch {
      setError(friendlyError("The entry was not saved. Please try again."));
      return {};
    }
    load();
    return null;
  }

  async function remove(row: Row) {
    if (!confirm(`Delete “${row.title}” (${formatMoney(row.amount)})?`)) return;
    try {
      const { data: gone, error: failure } = await client.from("clinic_ledger_entries").delete().eq("id", row.id).select("id");
      if (failure || !gone?.length) return setError("The entry was not deleted.");
      load();
    } catch {
      setError(friendlyError("The entry was not deleted. Please try again."));
    }
  }

  const monthRows = filterRows(data ?? [], { month, branch });
  const summary = summariseMonth(monthRows);
  const shown = filterRows(monthRows, { month, type, category, search });

  function download() {
    const url = URL.createObjectURL(new Blob([ledgerCsv(shown)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `modern-denticare-ledger-${month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const cards = [["Total Monthly Income", formatMoney(summary.income)], ["Total Monthly Expenses", formatMoney(summary.expense)], [`Net ${summary.net < 0 ? "Deficit" : "Surplus"}`, formatMoney(summary.net)], ["Profit Margin", formatMargin(summary.margin)]];
  return (
    <div className="space-y-6">
      <button type="button" onClick={load} className={buttonStyles.secondary}>Refresh figures</button>
      <Alert message={error} />
      {!data ? !error && <p role="status">Loading the month…</p> : (
        <>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map(([name, value]) => <div key={name} className="rounded-2xl bg-mint-50 p-5"><dt className="text-sm font-semibold text-slate-body">{name}</dt><dd className={`mt-1 break-words text-2xl font-bold ${name === "Net Deficit" ? "text-red-800" : ""}`}>{value}</dd></div>)}
          </dl>
          <p className="text-sm text-slate-body">Cash received and spent in the month, including invoice payments. These are management figures, not tax accounts.</p>
          <div className="grid gap-4 lg:grid-cols-2">
            <Breakdown title="Income by category" items={summary.incomeBy} total={summary.income} />
            <Breakdown title="Expenses by category" items={summary.expenseBy} total={summary.expense} />
          </div>
        </>
      )}
      <EntryForm onSave={add} />
      {data && (
        <section aria-labelledby="ledger-heading" className="space-y-4">
          <h2 id="ledger-heading" className="text-2xl font-bold">Ledger</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Show type">{(p) => <select {...p} value={type} onChange={(e) => setType(e.target.value as EntryType | "all")}><option value="all">Income and expenses</option>{entryTypes.map((t) => <option key={t} value={t}>{t === "income" ? "Income" : "Expenses"}</option>)}</select>}</Field>
            <Field label="Show category">{(p) => <select {...p} value={category} onChange={(e) => setCategory(e.target.value as Category | "all")}><option value="all">All categories</option>{ledgerCategories.map((c) => <option key={c} value={c}>{categoryNames[c]}</option>)}</select>}</Field>
            <Field label="Search the ledger">{(p) => <input {...p} type="search" value={search} onChange={(e) => setSearch(e.target.value)} />}</Field>
          </div>
          <button type="button" onClick={download} disabled={shown.length === 0} className={`${buttonStyles.secondary} disabled:opacity-60`}>Export CSV ({shown.length})</button>
          {shown.length === 0 ? <p>No entries match.</p> : (
            <ul className="space-y-3">
              {shown.map((r) => (
                <li key={`${r.source}-${r.id}`} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-mint-200 p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-leaf">{formatDate(r.entry_date)} · {categoryNames[r.category]}</p>
                    <h3 className="break-words font-bold">{r.title}</h3>
                    <p className="break-words text-sm">{[r.vendor_or_source, r.reference_number, methodLabels[r.payment_method], r.clinic_branch].filter(Boolean).join(" · ")}</p>
                    {r.notes && <p className="break-words text-sm text-slate-body">{r.notes}</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold">{r.entry_type === "expense" ? "Expense " : "Income "}{formatMoney(r.amount)}</p>
                    {r.source === "manual" ? <button type="button" onClick={() => void remove(r)} aria-label={`Delete entry ${r.title}`} className="min-h-11 font-semibold text-red-800 underline">Delete</button> : <p className="text-sm text-slate-body">From billing</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function Ledger({ client }: { client: SupabaseClient }) {
  const [month, setMonth] = useState(() => todayInClinic().slice(0, 7));
  const [branch, setBranch] = useState("");
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Month">{(p) => <input {...p} type="month" value={month} max={todayInClinic().slice(0, 7)} onChange={(e) => { if (isMonth(e.target.value)) setMonth(e.target.value); }} />}</Field>
        <Field label="Branch">{(p) => <select {...p} value={branch} onChange={(e) => setBranch(e.target.value)}><option value="">All branches</option>{branches.map((b) => <option key={b}>{b}</option>)}</select>}</Field>
      </div>
      <Month key={month} client={client} month={month} branch={branch} />
    </div>
  );
}

export function Finance() {
  return <DoctorGate>{({ client, admin }) => (admin ? <Ledger client={client} /> : <p className="text-lg">Only the clinic admin can see finances.</p>)}</DoctorGate>;
}
