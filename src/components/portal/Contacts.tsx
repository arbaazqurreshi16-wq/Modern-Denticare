"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { categoryLabels, checkContact, contactCategories, filterContacts, type Contact, type ContactCategory, type ContactValues, type Errors } from "@/lib/portal/portal";
import { formatDate } from "@/lib/entries";
import { buttonStyles } from "../ui";
import { Alert, Field } from "./Field";
import { useRows } from "./useRows";

const empty: ContactValues = { category: "", name: "", phone: "", alt_phone: "", location: "", notes: "" };

function ContactForm({ initial, onSave, onCancel }: { initial: ContactValues; onSave: (v: ContactValues) => Promise<boolean>; onCancel: () => void }) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Errors<ContactValues>>({});
  const [busy, setBusy] = useState(false);
  const bind = (key: keyof ContactValues) => ({ value: values[key], onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value })) });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const checked = checkContact(values);
    setErrors(checked.ok ? {} : checked.errors);
    if (!checked.ok) return;
    setBusy(true);
    if (await onSave(checked.value)) onCancel();
    setBusy(false);
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Contact details" className="grid gap-4 rounded-2xl border-2 border-leaf bg-mint-50 p-5 sm:grid-cols-2">
      <Field label="Category" error={errors.category}>{(p) => <select {...p} {...bind("category")}><option value="">Choose</option>{contactCategories.map((c) => <option key={c} value={c}>{categoryLabels[c]}</option>)}</select>}</Field>
      <Field label="Name" error={errors.name}>{(p) => <input {...p} {...bind("name")} maxLength={80} />}</Field>
      <Field label="Phone" error={errors.phone}>{(p) => <input {...p} {...bind("phone")} type="tel" maxLength={24} />}</Field>
      <Field label="Other phone (optional)" error={errors.alt_phone}>{(p) => <input {...p} {...bind("alt_phone")} type="tel" maxLength={24} />}</Field>
      <Field label="Location (optional)" error={errors.location}>{(p) => <input {...p} {...bind("location")} maxLength={120} />}</Field>
      <Field label="Notes (optional)" error={errors.notes}>{(p) => <textarea {...p} {...bind("notes")} rows={2} maxLength={400} />}</Field>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="submit" disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>{busy ? "Saving…" : "Save contact"}</button>
        <button type="button" onClick={onCancel} className={buttonStyles.secondary}>Cancel</button>
      </div>
    </form>
  );
}

export function Contacts({ client, admin }: { client: SupabaseClient; admin: boolean }) {
  const { rows, error, load, change } = useRows<Contact>(client, "clinic_contacts", "updated_at");
  const [category, setCategory] = useState<ContactCategory | "all">("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<string | null>(null);   // a contact id, or "new"

  const save = (id: string) => (value: ContactValues) =>
    change(() => (id === "new" ? client.from("clinic_contacts").insert(value) : client.from("clinic_contacts").update(value).eq("id", id)).select("id"));
  const shown = filterContacts(rows ?? [], category, search);

  return (
    <div className="space-y-5">
      <div role="group" aria-label="Contact category" className="flex flex-wrap gap-2">
        {(["all", ...contactCategories] as const).map((c) => <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)} className={category === c ? buttonStyles.primary : buttonStyles.secondary}>{c === "all" ? "All" : categoryLabels[c]}</button>)}
      </div>
      <div className="max-w-md"><Field label="Search contacts">{(p) => <input {...p} type="search" value={search} onChange={(e) => setSearch(e.target.value)} />}</Field></div>
      <div className="flex flex-wrap gap-2">
        {admin && editing !== "new" && <button type="button" onClick={() => setEditing("new")} className={buttonStyles.primary}>Add contact</button>}
        <button type="button" onClick={load} className={buttonStyles.secondary}>Refresh</button>
      </div>
      {admin && editing === "new" && <ContactForm initial={{ ...empty, category: category === "all" ? "" : category }} onSave={save("new")} onCancel={() => setEditing(null)} />}
      <Alert message={error} />
      {!rows ? !error && <p role="status">Loading contacts…</p> : shown.length === 0 ? <p>No contacts here yet.</p> : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {shown.map((c) => (
            <li key={c.id} className={editing === c.id ? "lg:col-span-2" : "rounded-2xl border border-mint-200 p-5"}>
              {admin && editing === c.id ? <ContactForm initial={c} onSave={save(c.id)} onCancel={() => setEditing(null)} /> : (
                <>
                  <p className="text-sm font-bold text-leaf">{categoryLabels[c.category]}</p>
                  <h3 className="break-words text-xl font-bold">{c.name}</h3>
                  {[c.phone, c.alt_phone].filter(Boolean).map((n) => <p key={n}><a href={`tel:${n}`} className="inline-flex min-h-11 items-center font-semibold text-leaf underline">{n}</a></p>)}
                  {c.location && <p className="break-words">{c.location}</p>}
                  {c.notes && <p className="mt-1 whitespace-pre-wrap break-words text-slate-body">{c.notes}</p>}
                  <p className="mt-2 text-sm text-slate-body">Updated {formatDate(c.updated_at)}</p>
                  {admin && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" onClick={() => setEditing(c.id)} className={buttonStyles.secondary} aria-label={`Edit ${c.name}`}>Edit</button>
                      <button type="button" aria-label={`Delete ${c.name}`} onClick={() => { if (confirm(`Delete ${c.name}?`)) void change(() => client.from("clinic_contacts").delete().eq("id", c.id).select("id")); }} className="min-h-11 px-3 font-semibold text-red-800 underline">Delete</button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
