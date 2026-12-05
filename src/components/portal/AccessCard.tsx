"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { portalError, type AccessStatus } from "@/lib/portal/portal";
import { friendlyError } from "@/lib/supabase/errors";
import { buttonStyles } from "../ui";
import { Alert, Field } from "./Field";

/** What a signed-in visitor without access sees. It loads only their own request, never portal data. */
export function AccessCard({ client, user, onApproved }: { client: SupabaseClient; user: User; onApproved: () => void }) {
  const [status, setStatus] = useState<AccessStatus | "none" | null>(null);
  const [name, setName] = useState(String(user.user_metadata?.full_name ?? ""));
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    const failed = () => setError(friendlyError("Could not check your request. Please try again."));
    void client.from("doctor_access").select("status").eq("user_id", user.id).maybeSingle().then(({ data, error: failure }) => {
      if (failure) return failed();
      setStatus((data?.status as AccessStatus | undefined) ?? "none");
    }, failed);
  }, [client, user.id]);

  useEffect(load, [load]);

  async function call(fn: "request_doctor_access" | "claim_doctor_invite", args: Record<string, string>) {
    setBusy(true);
    setError("");
    try {
      const { data, error: failure } = await client.rpc(fn, args);
      if (failure) setError(portalError(failure.message));
      else if (fn === "claim_doctor_invite" && data !== true) setError("That code is not valid for your email, or it has expired.");
      else if (fn === "claim_doctor_invite") onApproved();
      else load();
    } catch {
      setError(friendlyError("That did not work. Please try again."));
    }
    setBusy(false);
  }

  function request(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) return setError("Please enter your full name.");
    void call("request_doctor_access", { p_full_name: name.trim() });
  }

  function claim(event: FormEvent) {
    event.preventDefault();
    if (!code.trim()) return setError("Please enter your invite code.");
    void call("claim_doctor_invite", { p_code: code.trim() });
  }

  return (
    <div className="max-w-xl space-y-6 rounded-2xl border-2 border-leaf p-6">
      <div>
        <h2 className="text-2xl font-bold">{status === "pending" ? "Your request is pending" : status === "revoked" ? "Your access has been removed" : "Request Doctor Access"}</h2>
        <p className="mt-2 break-words text-slate-body">Signed in as {user.email}. This workspace is only for doctors the clinic has approved.</p>
      </div>
      {status === null && !error && <p role="status">Checking your request…</p>}
      {status === "none" && (
        <form onSubmit={request} noValidate className="space-y-4">
          <Field label="Your full name">{(p) => <input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />}</Field>
          <button type="submit" disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>Request access</button>
        </form>
      )}
      {status === "pending" && (
        <div className="space-y-3">
          <p role="status">Status: <strong>pending</strong>. The clinic admin will check it. You may be asked to confirm by phone.</p>
          <button type="button" onClick={() => { onApproved(); load(); }} className={buttonStyles.secondary}>Check again</button>
        </div>
      )}
      {status === "revoked" && <p role="status">Please contact the clinic admin if you think this is a mistake.</p>}
      <Alert message={error} />
      <form onSubmit={claim} noValidate className="space-y-3 border-t border-mint-200 pt-5">
        <Field label="Have an invite code?">{(p) => <input {...p} value={code} onChange={(e) => setCode(e.target.value)} maxLength={40} autoComplete="off" autoCapitalize="none" spellCheck={false} />}</Field>
        <button type="submit" disabled={busy} className={`${buttonStyles.secondary} disabled:opacity-60`}>Use invite code</button>
      </form>
    </div>
  );
}
