"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDate } from "@/lib/entries";
import { checkInvite, portalError, type DoctorAccess, type Errors, type InviteValues } from "@/lib/portal/portal";
import { friendlyError } from "@/lib/supabase/errors";
import { useAdmin } from "@/lib/supabase/useAdmin";
import { AdminNav } from "./AdminNav";
import { Alert, Field } from "./portal/Field";
import { useRows } from "./portal/useRows";
import { SetupNotice } from "./SetupNotice";
import { ButtonLink, buttonStyles } from "./ui";

const filters = ["pending", "approved", "revoked"] as const;
const blank: InviteValues = { email: "", full_name: "", role_label: "" };

function Row({ row, busy, onSet, onInvite }: { row: DoctorAccess; busy: boolean; onSet: (status: "approved" | "revoked", role: string) => void; onInvite: (role: string) => void }) {
  const [role, setRole] = useState(row.role_label);
  const waiting = !row.user_id && row.status === "approved";
  return (
    <li className="rounded-2xl border border-mint-200 p-5">
      <h3 className="break-words text-xl font-bold">{row.full_name}</h3>
      <p className="break-all">{row.email}</p>
      <p className="text-sm text-slate-body">{waiting ? "Pre-approved. No access until the invite code is used." : `Status: ${row.status}`} · Added {formatDate(row.created_at)}{row.approved_at && ` · Approved ${formatDate(row.approved_at)}`}</p>
      <div className="mt-3 max-w-sm"><Field label="Role label (optional)">{(p) => <input {...p} value={role} onChange={(e) => setRole(e.target.value)} maxLength={60} placeholder="Associate dentist" />}</Field></div>
      <div className="mt-3 flex flex-wrap gap-2">
        {row.user_id && row.status !== "approved" && <button type="button" disabled={busy} aria-label={`Approve ${row.full_name}`} onClick={() => onSet("approved", role)} className={buttonStyles.primary}>Approve</button>}
        {row.user_id && row.status === "approved" && <button type="button" disabled={busy} onClick={() => onSet("approved", role)} className={buttonStyles.secondary}>Save role</button>}
        {!row.user_id && <button type="button" disabled={busy} onClick={() => onInvite(role)} className={buttonStyles.secondary}>New invite code</button>}
        {row.status !== "revoked" && <button type="button" disabled={busy} aria-label={`Revoke ${row.full_name}`} onClick={() => { if (confirm(`Revoke access for ${row.full_name}?`)) onSet("revoked", role); }} className="min-h-11 px-3 font-semibold text-red-800 underline">Revoke</button>}
      </div>
    </li>
  );
}

function Manage({ client }: { client: SupabaseClient }) {
  const { rows, error, load, change } = useRows<DoctorAccess>(client, "doctor_access", "created_at");
  const [filter, setFilter] = useState<(typeof filters)[number]>("pending");
  const [values, setValues] = useState(blank);
  const [errors, setErrors] = useState<Errors<InviteValues>>({});
  const [problem, setProblem] = useState("");
  const [invite, setInvite] = useState<{ email: string; code: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const bind = (key: keyof InviteValues) => ({ value: values[key], onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value })) });

  async function sendInvite(details: InviteValues) {
    const checked = checkInvite(details);
    if (!checked.ok) { setProblem(Object.values(checked.errors)[0] ?? ""); return checked; }
    setBusy(true);
    setProblem("");
    setInvite(null);
    try {
      const { data, error: failure } = await client.rpc("admin_invite_doctor", { p_email: checked.value.email, p_full_name: checked.value.full_name, p_role_label: checked.value.role_label });
      if (failure || typeof data !== "string") setProblem(portalError(failure?.message));
      else { setInvite({ email: checked.value.email, code: data }); setValues(blank); load(); }
    } catch {
      setProblem(friendlyError("Could not create the invite. Please try again."));
    }
    setBusy(false);
    return checked;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const checked = checkInvite(values);
    setErrors(checked.ok ? {} : checked.errors);
    if (checked.ok) await sendInvite(values);
  }

  async function setAccess(id: string, status: "approved" | "revoked", role: string) {
    setBusy(true);
    await change(async () => {
      const { data, error: failure } = await client.rpc("admin_set_doctor_access", { p_id: id, p_status: status, p_role_label: role.trim() });
      return { error: failure ?? (data === true ? null : "not changed"), data: null };
    });
    setBusy(false);
  }

  const shown = (rows ?? []).filter((r) => r.status === filter);
  return (
    <div className="space-y-8">
      <form onSubmit={submit} noValidate aria-label="Pre-approve a doctor" className="grid gap-4 rounded-2xl bg-mint-50 p-5 sm:grid-cols-3">
        <div className="sm:col-span-3"><h2 className="text-2xl font-bold">Pre-approve a doctor</h2><p className="mt-1 text-slate-body">You get a one-time code, valid for 7 days. Share it privately. Access starts when the doctor signs in with this email and enters it.</p></div>
        <Field label="Email" error={errors.email}>{(p) => <input {...p} {...bind("email")} type="email" maxLength={254} />}</Field>
        <Field label="Doctor’s name" error={errors.full_name}>{(p) => <input {...p} {...bind("full_name")} maxLength={80} />}</Field>
        <Field label="Role (optional)" error={errors.role_label}>{(p) => <input {...p} {...bind("role_label")} maxLength={60} />}</Field>
        <div className="sm:col-span-3"><button type="submit" disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>Create invite code</button></div>
        <div className="sm:col-span-3"><Alert message={problem} /></div>
        <div role="status" className="sm:col-span-3">
          {invite && <div className="rounded-xl border-2 border-leaf bg-white p-4"><p className="break-all">Invite code for {invite.email}:</p><p className="my-2 select-all font-mono text-2xl font-bold tracking-wider">{invite.code}</p><p className="text-sm">Copy it now: it is not shown again. They enter it at /doctor.</p></div>}
        </div>
      </form>

      <div className="space-y-4">
        <h2 className="text-2xl font-bold">Access list</h2>
        <p className="rounded-xl border-2 border-amber-600 bg-amber-50 p-4 font-semibold">Sign-up does not check email addresses. Before you approve a request, confirm by phone or in person that it is really that doctor.</p>
        <div className="flex flex-wrap gap-2">
          <div role="group" aria-label="Access status" className="flex flex-wrap gap-2">
            {filters.map((f) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`${filter === f ? buttonStyles.primary : buttonStyles.secondary} capitalize`}>{f} ({(rows ?? []).filter((r) => r.status === f).length})</button>)}
          </div>
          <button type="button" onClick={load} className={buttonStyles.secondary}>Refresh</button>
        </div>
        <Alert message={error} />
        {!rows ? !error && <p role="status">Loading…</p> : shown.length === 0 ? <p>No {filter} entries.</p> : (
          <ul className="space-y-4">{shown.map((r) => <Row key={`${r.id}-${r.role_label}`} row={r} busy={busy} onSet={(s, role) => void setAccess(r.id, s, role)} onInvite={(role) => void sendInvite({ email: r.email, full_name: r.full_name, role_label: role })} />)}</ul>
        )}
      </div>
    </div>
  );
}

export function AdminDoctors() {
  const { user, client, admin } = useAdmin();
  if (!client) return <SetupNotice />;
  if (user === undefined) return <p role="status">Loading…</p>;
  if (!user) return <ButtonLink href="/login">Log in</ButtonLink>;
  if (admin === null) return <p role="status">Checking access…</p>;
  if (!admin) return <p className="text-lg">This page is only for the clinic team.</p>;
  return <><AdminNav /><Manage client={client} /></>;
}
