"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDate } from "@/lib/entries";
import { billingError, formatMoney, invoiceLimit, invoiceStatuses, statusLabels, type Invoice, type NewInvoice } from "@/lib/portal/billing";
import { friendlyError } from "@/lib/supabase/errors";
import { branches } from "../patients/PatientForm";
import { todayInClinic } from "../patients/today";
import { rows, useLoad } from "../patients/useLoad";
import { DoctorGate } from "../portal/DoctorGate";
import { Alert, Field } from "../portal/Field";
import { buttonStyles } from "../ui";
import { InvoiceForm } from "./InvoiceForm";

function Billing({ client }: { client: SupabaseClient }) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [branch, setBranch] = useState("");
  const [status, setStatus] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(typed.trim()), 300);
    return () => clearTimeout(timer);
  }, [typed]);

  const { data, error, load } = useLoad(useCallback(() => rows<Invoice[]>(client.rpc("search_invoices", { p_query: query, p_branch: branch, p_status: status })), [client, query, branch, status]));

  async function create(invoice: NewInvoice, paidNow: number, method: string) {
    try {
      const { data: saved, error: failure } = await client.from("clinic_invoices").insert(invoice).select("id").single();
      if (failure || !saved) return billingError(failure?.message, "The invoice was not saved. Check your access and try again.");
      let unpaid = false;
      if (paidNow > 0) {
        // The invoice exists now: if the payment fails, show it so the payment can be added there (never twice).
        const result = await Promise.resolve(client.rpc("record_invoice_payment", { p_invoice: saved.id, p_amount: paidNow, p_method: method, p_date: todayInClinic(), p_note: "" })).catch(() => ({ error: true }));
        unpaid = Boolean(result.error);
      }
      router.push(`/doctor/billing/${saved.id}${unpaid ? "?payment=failed" : ""}`);
      return "";
    } catch {
      return friendlyError("The invoice was not saved. Check the list before trying again.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Search by name, phone or invoice number">{(p) => <input {...p} type="search" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={80} autoComplete="off" />}</Field>
        <Field label="Branch">{(p) => <select {...p} value={branch} onChange={(e) => setBranch(e.target.value)}><option value="">All branches</option>{branches.map((b) => <option key={b}>{b}</option>)}</select>}</Field>
        <Field label="Payment status">{(p) => <select {...p} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option>{invoiceStatuses.map((s) => <option key={s} value={s}>{statusLabels[s]}</option>)}</select>}</Field>
      </div>
      <div className="flex flex-wrap gap-2">
        {!adding && <button type="button" onClick={() => setAdding(true)} className={buttonStyles.primary}>New invoice</button>}
        <button type="button" onClick={load} className={buttonStyles.secondary}>Refresh</button>
      </div>
      {adding && <InvoiceForm client={client} onSave={create} onCancel={() => setAdding(false)} />}
      <Alert message={error} />
      {!data ? !error && <p role="status">Loading invoices…</p> : data.length === 0 ? <p role="status">No invoices match.</p> : (
        <>
          <p role="status" className="text-sm text-slate-body">{data.length > invoiceLimit ? `Showing the latest ${invoiceLimit}. Search or filter to narrow the list.` : `${data.length} shown`}</p>
          <ul className="space-y-3">
            {data.slice(0, invoiceLimit).map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-mint-200 p-4">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-leaf">{statusLabels[i.payment_status]} · {formatDate(i.issued_date)} · {i.clinic_branch}</p>
                  <h2 className="break-words text-lg font-bold"><Link href={`/doctor/billing/${i.id}`} prefetch={false} className="inline-flex min-h-11 items-center underline">{i.invoice_number} · {i.patient_name}</Link></h2>
                </div>
                <p className="text-right"><strong className="block text-xl">{formatMoney(Number(i.total_amount))}</strong><span className="text-sm">Balance {formatMoney(Number(i.balance_due))}</span></p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function InvoiceList() {
  return <DoctorGate>{({ client }) => <Billing client={client} />}</DoctorGate>;
}
