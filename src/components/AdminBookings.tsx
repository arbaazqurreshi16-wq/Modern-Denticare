"use client";

import { useCallback, useEffect, useState } from "react";
import { booking, services } from "@/data/clinic";
import { formatDate } from "@/lib/entries";
import { slotLabel } from "@/lib/booking";
import { friendlyError } from "@/lib/supabase/errors";
import { useAdmin } from "@/lib/supabase/useAdmin";
import { ButtonLink, buttonStyles } from "./ui";
import { AdminNav } from "./AdminNav";
import { SetupNotice } from "./SetupNotice";

const statuses = ["new", "contacted", "confirmed", "cancelled"] as const;
type Status = (typeof statuses)[number];

interface Booking { id: string; name: string; phone: string; service: string; preferred_date: string; slot: string; notes: string; status: Status; created_at: string }

export function AdminBookings() {
  const { user, client, admin } = useAdmin();
  const [filter, setFilter] = useState<Status>("new");
  const [list, setList] = useState<{ filter: Status; rows: Booking[] } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    if (!client || !admin) return;
    const failed = () => setError(friendlyError("Could not load the requests. Please try again."));
    void client.from("bookings").select("id,name,phone,service,preferred_date,slot,notes,status,created_at").eq("status", filter)
      .order("preferred_date", { ascending: true }).order("created_at", { ascending: true }).limit(100)
      .then(({ data, error: failure }) => {
        if (failure) return failed();
        setError("");
        setList({ filter, rows: data as Booking[] });
      }, failed);
  }, [client, admin, filter]);

  useEffect(load, [load]);

  async function change(id: string, status: Status | "delete") {
    if (!client) return;
    if (status === "delete" && !confirm("Delete this request for good?")) return;
    try {
      const table = client.from("bookings");
      const { error: failure } = await (status === "delete" ? table.delete() : table.update({ status })).eq("id", id);
      if (failure) return setError("Could not update. Please try again.");
    } catch {
      return setError(friendlyError("Could not update. Please try again."));
    }
    load();
  }

  if (!client) return <SetupNotice />;
  if (user === undefined) return <p role="status">Loading…</p>;
  if (!user) return <ButtonLink href="/login">Log in</ButtonLink>;
  if (admin === null) return <p role="status">Checking access…</p>;
  if (!admin) return <p className="text-lg">This page is only for the clinic team.</p>;

  const rows = list?.filter === filter ? list.rows : null;
  return (
    <div className="space-y-5">
      <AdminNav />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Status" className="flex flex-wrap gap-2">
          {statuses.map((s) => <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)} className={`${filter === s ? buttonStyles.primary : buttonStyles.secondary} capitalize`}>{s}</button>)}
        </div>
        <button type="button" onClick={load} className={buttonStyles.secondary}>Refresh</button>
      </div>
      <p className="text-slate-body">Marking a request here does not message the patient. Call or WhatsApp them yourself. Up to 100 requests are shown, earliest date first.</p>
      <p role="alert" className={error ? "rounded-xl bg-red-50 p-4 font-semibold text-red-800" : "sr-only"}>{error}</p>
      {!rows ? !error && <p role="status">Loading requests…</p> : rows.length === 0 ? <p>No {filter} requests.</p> : (
        <ul className="space-y-4">
          {rows.map((b) => {
            const slot = booking.slots.find((s) => s.id === b.slot);
            return (
              <li key={b.id} className="rounded-2xl border border-mint-200 p-5">
                <h2 className="break-words text-xl font-bold">{b.name}</h2>
                <p><a href={`tel:+91${b.phone}`} className="inline-flex min-h-11 items-center font-semibold text-leaf underline">{b.phone}</a></p>
                <p>{services.find((s) => s.slug === b.service)?.name ?? "Not sure yet"}</p>
                <p className="font-semibold">{formatDate(`${b.preferred_date}T12:00:00Z`)} · {slot ? slotLabel(slot) : b.slot}</p>
                {b.notes && <p className="mt-2 whitespace-pre-wrap break-words">{b.notes}</p>}
                <p className="mt-2 text-sm text-slate-body">Received {formatDate(b.created_at)}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {statuses.filter((s) => s !== b.status).map((s) => <button key={s} type="button" onClick={() => change(b.id, s)} className={`${buttonStyles.secondary} capitalize`}>Mark {s}</button>)}
                  <button type="button" onClick={() => change(b.id, "delete")} className="min-h-11 px-3 font-semibold text-red-800 underline">Delete</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
