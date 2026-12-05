"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkRestock, filterRestock, restockLocations, restockStatuses, urgencies, type Errors, type RestockItem, type RestockStatus, type RestockValues } from "@/lib/portal/portal";
import { formatDate } from "@/lib/entries";
import { buttonStyles } from "../ui";
import { Alert, Field } from "./Field";
import { useRows } from "./useRows";

const blank = (): RestockValues => ({ item_name: "", category: "", clinic_location: restockLocations()[0], quantity_needed: "1", urgency: "normal", notes: "" });
const categoryIdeas = ["Consumables", "Anaesthetics", "Instruments", "Infection control", "Lab materials", "Equipment parts"];

export function Restock({ client, admin }: { client: SupabaseClient; admin: boolean }) {
  const { rows, error, load, change } = useRows<RestockItem>(client, "restock_items", "updated_at");
  const [status, setStatus] = useState<RestockStatus | "all">("needed");
  const [location, setLocation] = useState("all");
  const [values, setValues] = useState(blank);
  const [errors, setErrors] = useState<Errors<RestockValues>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const bind = (key: keyof RestockValues) => ({ value: values[key], onChange: (e: { target: { value: string } }) => { setValues((v) => ({ ...v, [key]: e.target.value })); setNote(""); } });

  async function add(event: FormEvent) {
    event.preventDefault();
    const checked = checkRestock(values);
    setErrors(checked.ok ? {} : checked.errors);
    setNote("");
    if (!checked.ok) return;
    setBusy(true);
    if (await change(() => client.from("restock_items").insert(checked.value).select("id"))) {
      setValues(blank());
      setNote(`Added ${checked.value.item_name}.`);
    }
    setBusy(false);
  }

  const places = restockLocations(rows ?? []);
  const shown = filterRestock(rows ?? [], status, location);

  return (
    <div className="space-y-8">
      <form onSubmit={add} noValidate aria-label="Add an item to restock" className="grid gap-4 rounded-2xl bg-mint-50 p-5 sm:grid-cols-2 lg:grid-cols-3">
        <h3 className="text-xl font-bold sm:col-span-2 lg:col-span-3">Add an item that needs restocking</h3>
        <Field label="Item name" error={errors.item_name}>{(p) => <input {...p} {...bind("item_name")} maxLength={100} />}</Field>
        <Field label="Category" error={errors.category}>{(p) => <><input {...p} {...bind("category")} maxLength={40} list="restock-categories" /><datalist id="restock-categories">{categoryIdeas.map((c) => <option key={c} value={c} />)}</datalist></>}</Field>
        <Field label="Clinic location" error={errors.clinic_location}>{(p) => <select {...p} {...bind("clinic_location")}>{places.map((l) => <option key={l}>{l}</option>)}</select>}</Field>
        <Field label="Quantity needed" error={errors.quantity_needed}>{(p) => <input {...p} {...bind("quantity_needed")} type="number" min={1} max={10000} inputMode="numeric" />}</Field>
        <Field label="Urgency" error={errors.urgency}>{(p) => <select {...p} {...bind("urgency")} className={`${p.className} capitalize`}>{urgencies.map((u) => <option key={u} value={u}>{u}</option>)}</select>}</Field>
        <Field label="Notes (optional)" error={errors.notes}>{(p) => <input {...p} {...bind("notes")} maxLength={400} />}</Field>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-3">
          <button type="submit" disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>{busy ? "Adding…" : "Add item"}</button>
          <p role="status" className="font-semibold">{note}</p>
        </div>
      </form>

      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div role="group" aria-label="Item status" className="flex flex-wrap gap-2">
            {(["needed", "ordered", "restocked", "all"] as const).map((s) => <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)} className={`${status === s ? buttonStyles.primary : buttonStyles.secondary} capitalize`}>{s}</button>)}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Filter by location">{(p) => <select {...p} value={location} onChange={(e) => setLocation(e.target.value)}><option value="all">All locations</option>{places.map((l) => <option key={l}>{l}</option>)}</select>}</Field>
            <button type="button" onClick={load} className={buttonStyles.secondary}>Refresh</button>
          </div>
        </div>
        <Alert message={error} />
        {!rows ? !error && <p role="status">Loading items…</p> : shown.length === 0 ? <p>No items match.</p> : (
          <ul className="space-y-4">
            {shown.map((r) => (
              <li key={r.id} className={`rounded-2xl border p-5 ${r.urgency === "urgent" && r.status === "needed" ? "border-2 border-amber-600 bg-amber-50" : "border-mint-200"}`}>
                <p className="text-sm font-bold capitalize text-leaf">{r.status} · {r.urgency} urgency</p>
                <h3 className="break-words text-xl font-bold">{r.item_name} × {r.quantity_needed}</h3>
                <p className="break-words">{r.category} · {r.clinic_location}</p>
                {r.notes && <p className="mt-1 whitespace-pre-wrap break-words text-slate-body">{r.notes}</p>}
                <p className="mt-2 text-sm text-slate-body">Updated {formatDate(r.updated_at)}{r.updated_by_name && ` by ${r.updated_by_name}`}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {restockStatuses.filter((s) => s !== r.status).map((s) => <button key={s} type="button" aria-label={`Mark ${r.item_name} as ${s}`} onClick={() => change(() => client.from("restock_items").update({ status: s }).eq("id", r.id).select("id"))} className={buttonStyles.secondary}>Mark {s}</button>)}
                  {admin && <button type="button" aria-label={`Delete ${r.item_name}`} onClick={() => { if (confirm(`Delete ${r.item_name}?`)) void change(() => client.from("restock_items").delete().eq("id", r.id).select("id")); }} className="min-h-11 px-3 font-semibold text-red-800 underline">Delete</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
