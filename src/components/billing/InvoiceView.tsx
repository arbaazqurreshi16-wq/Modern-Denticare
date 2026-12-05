"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { billingError, checkPayment, formatMoney, methodLabels, paymentMethods, type Invoice, type Payment, type PaymentValues } from "@/lib/portal/billing";
import type { Errors } from "@/lib/portal/portal";
import { friendlyError } from "@/lib/supabase/errors";
import { todayInClinic } from "../patients/today";
import { rows, useLoad } from "../patients/useLoad";
import { DoctorGate } from "../portal/DoctorGate";
import { Alert, Field } from "../portal/Field";
import { ButtonLink, buttonStyles } from "../ui";
import { Receipt } from "./Receipt";

const blank = (): PaymentValues => ({ amount: "", method: "cash", date: todayInClinic(), note: "" });

function View({ client, id, userId, admin }: { client: SupabaseClient; id: string; userId: string; admin: boolean }) {
  const paymentFailed = useSearchParams().get("payment") === "failed";
  const { data, error, setError, load } = useLoad(useCallback(async () => {
    const invoice = await rows<Invoice | null>(client.from("clinic_invoices").select("*").eq("id", id).maybeSingle());
    const payments = invoice ? await rows<Payment[]>(client.from("clinic_invoice_payments").select("*").eq("invoice_id", id).order("created_at")) : [];
    return { invoice, payments };
  }, [client, id]));
  const [mode, setMode] = useState<"pay" | "refund" | "void" | null>(null);
  const [values, setValues] = useState(blank);
  const [errors, setErrors] = useState<Errors<PaymentValues>>({});
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const bind = (key: keyof PaymentValues) => ({ value: values[key], onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value })) });

  async function call(fn: "record_invoice_payment" | "void_invoice", args: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const { error: failure } = await client.rpc(fn, { p_invoice: id, ...args });
      if (failure) setError(billingError(failure.message));
      else { setMode(null); load(); }
    } catch {
      setError(friendlyError("That did not work. Refresh before trying again."));
    }
    setBusy(false);
  }

  const invoice = data?.invoice;
  const balance = Number(invoice?.balance_due ?? 0), paid = Number(invoice?.amount_paid ?? 0);
  const open = invoice && invoice.payment_status !== "void";

  function start(next: "pay" | "refund" | "void", amount: string) {
    setMode(next);
    setErrors({});
    setValues({ ...blank(), amount });
    setReason("");
  }

  function pay(event: FormEvent) {
    event.preventDefault();
    const checked = checkPayment(values, { balance, paid, today: todayInClinic(), refund: mode === "refund" });
    setErrors(checked.ok ? {} : checked.errors);
    if (checked.ok) void call("record_invoice_payment", checked.value);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 print:hidden">
        <ButtonLink href="/doctor/billing" variant="secondary">All invoices</ButtonLink>
        {invoice && <button type="button" onClick={() => window.print()} className={buttonStyles.primary}>Print or save as PDF</button>}
        {open && balance > 0 && <button type="button" onClick={() => start("pay", "")} className={buttonStyles.secondary}>Record part payment</button>}
        {open && balance > 0 && <button type="button" onClick={() => start("pay", balance.toFixed(2))} className={buttonStyles.secondary}>Mark paid</button>}
        {open && admin && paid > 0 && <button type="button" onClick={() => start("refund", "")} className={buttonStyles.secondary}>Record refund</button>}
        {open && (admin || invoice.created_by === userId) && <button type="button" onClick={() => start("void", "")} className="min-h-11 px-3 font-semibold text-red-800 underline">Void invoice</button>}
      </div>
      {paymentFailed && invoice && paid === 0 && <p role="alert" className="rounded-xl bg-amber-50 p-4 font-semibold print:hidden">The invoice was saved, but the payment was not recorded. Add it with “Mark paid” or “Record part payment”.</p>}
      <div className="print:hidden"><Alert message={error} /></div>
      {(mode === "pay" || mode === "refund") && invoice && (
        <form onSubmit={pay} noValidate aria-label={mode === "refund" ? "Record refund" : "Record payment"} className="grid gap-4 rounded-2xl bg-mint-50 p-5 sm:grid-cols-4 print:hidden">
          <Field label="Amount (₹)" error={errors.amount}>{(p) => <input {...p} {...bind("amount")} inputMode="decimal" maxLength={12} />}</Field>
          <Field label="Method" error={errors.method}>{(p) => <select {...p} {...bind("method")}>{paymentMethods.map((m) => <option key={m} value={m}>{methodLabels[m]}</option>)}</select>}</Field>
          <Field label="Date" error={errors.date}>{(p) => <input {...p} {...bind("date")} type="date" max={todayInClinic()} />}</Field>
          <Field label={mode === "refund" ? "Reason" : "Note (optional)"} error={errors.note}>{(p) => <input {...p} {...bind("note")} maxLength={300} />}</Field>
          <p className="sm:col-span-4">{mode === "refund" ? `Received so far: ${formatMoney(paid)}` : `Balance: ${formatMoney(balance)}`}</p>
          <div className="flex flex-wrap gap-2 sm:col-span-4">
            <button type="submit" disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>{mode === "refund" ? "Save refund" : "Save payment"}</button>
            <button type="button" onClick={() => setMode(null)} className={buttonStyles.secondary}>Cancel</button>
          </div>
        </form>
      )}
      {mode === "void" && (
        <form onSubmit={(e) => { e.preventDefault(); if (reason.trim().length < 3) return setError("Please give a reason (at least 3 characters)."); if (confirm("Void this invoice? This cannot be undone.")) void call("void_invoice", { p_reason: reason.trim() }); }} noValidate aria-label="Void invoice" className="space-y-3 rounded-2xl border-2 border-red-700 p-5 print:hidden">
          {paid > 0 && <p className="font-semibold">Money has been received. An admin must record the refund first.</p>}
          <Field label="Reason for voiding">{(p) => <input {...p} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />}</Field>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy || paid > 0} className={`${buttonStyles.primary} disabled:opacity-60`}>Confirm void</button>
            <button type="button" onClick={() => setMode(null)} className={buttonStyles.secondary}>Cancel</button>
          </div>
        </form>
      )}
      {!data && !error && <p role="status">Loading invoice…</p>}
      {data && !invoice && <p>This invoice was not found.</p>}
      {invoice && <Receipt invoice={invoice} payments={data.payments} />}
    </div>
  );
}

export function InvoiceView({ id }: { id: string }) {
  return <DoctorGate>{({ client, user, admin }) => <View key={id} client={client} id={id} userId={user.id} admin={admin} />}</DoctorGate>;
}
