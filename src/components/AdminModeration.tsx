"use client";

import { useCallback, useEffect, useState } from "react";
import { formatDate, type Entry } from "@/lib/entries";
import { getBrowserClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/supabase/errors";
import { useUser } from "@/lib/supabase/session";
import { ButtonLink, buttonStyles } from "./ui";
import { SetupNotice } from "./SetupNotice";
import { Stars } from "./ReviewList";

type Filter = Entry["status"];

export function AdminModeration() {
  const user = useUser();
  const client = getBrowserClient();
  const uid = user?.id;
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [filter, setFilter] = useState<Filter>("pending");
  const [rows, setRows] = useState<Entry[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    if (!client) return;
    void client.from("entries").select("id,kind,rating,display_name,body,status,created_at").eq("status", filter).order("created_at", { ascending: false }).limit(100)
      .then(({ data }) => setRows((data ?? []) as Entry[]), () => setError(friendlyError("Could not load. Please try again.")));
  }, [client, filter]);

  useEffect(() => {
    if (!client || !uid) return;
    void client.rpc("is_admin").then(({ data }) => setAdmin(data === true), () => setAdmin(false));
  }, [client, uid]);

  useEffect(() => { if (admin) load(); }, [admin, load]);

  async function setStatus(id: string, status: Filter) {
    if (!client) return;
    try {
      const { error: failure } = await client.from("entries").update({ status }).eq("id", id);
      setError(failure ? "Could not update. Please try again." : "");
    } catch {
      setError(friendlyError("Could not update. Please try again."));
    }
    load();
  }

  if (!client) return <SetupNotice />;
  if (user === undefined) return <p role="status">Loading…</p>;
  if (!user) return <ButtonLink href="/login">Log in</ButtonLink>;
  if (admin === null) return <p role="status">Checking access…</p>;
  if (!admin) return <p className="text-lg">This page is only for the clinic team.</p>;

  return (
    <div>
      <div role="group" aria-label="Filter" className="flex flex-wrap gap-2">
        {(["pending", "approved", "rejected"] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`${filter === f ? buttonStyles.primary : buttonStyles.secondary} capitalize`}>{f}</button>
        ))}
      </div>
      <p role="alert" className="mt-3 font-semibold text-red-800">{error}</p>
      {rows.length === 0 ? <p className="mt-6 text-slate-body">Nothing here.</p> : (
        <ul className="mt-6 space-y-4">
          {rows.map((e) => (
            <li key={e.id} className="rounded-2xl border border-mint-200 p-5">
              {e.rating ? <Stars rating={e.rating} /> : <span className="text-sm font-bold text-leaf">Comment</span>}
              <p className="mt-2 whitespace-pre-wrap break-words text-lg">{e.body}</p>
              <p className="mt-2 text-sm text-slate-body">{e.display_name} · {formatDate(e.created_at)}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {e.status !== "approved" && <button type="button" onClick={() => setStatus(e.id, "approved")} className={buttonStyles.primary}>Approve</button>}
                {e.status !== "rejected" && <button type="button" onClick={() => setStatus(e.id, "rejected")} className={buttonStyles.secondary}>Reject</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
