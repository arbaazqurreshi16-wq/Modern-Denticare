"use client";

import Link from "next/link";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { booking, clinic, locations, services } from "@/data/clinic";
import type { BookingDraft } from "@/lib/ayan/types";
import { addDays, bookingSummary, notSure, slotLabel, validateBooking, type BookingErrors, type BookingValues } from "@/lib/booking";
import { clinicNow } from "@/lib/hours";
import { displayPhone, telHref, whatsappHref } from "@/lib/links";
import { friendlyError } from "@/lib/supabase/errors";
import { buttonStyles } from "./ui";

const control = "mt-1 min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3 py-2 text-base font-normal aria-[invalid=true]:border-2 aria-[invalid=true]:border-red-700";

export function ChatBookingCard({ draft, sent, onSent }: { draft: BookingDraft; sent?: boolean; onSent: () => void }) {
  const id = useId();
  const [values, setValues] = useState<BookingValues>({ name: "", phone: "", branch: locations[0].id, service: draft.service ?? notSure, date: draft.date ?? "", slot: draft.slot ?? "", notes: "" });
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<BookingErrors>({});
  const [problem, setProblem] = useState("");
  const [offer, setOffer] = useState(false);
  const [busy, setBusy] = useState(false);

  if (sent) {
    return <p role="status" className="rounded-2xl border-2 border-leaf bg-white p-4 font-semibold">Request sent. It is not booked until the clinic calls or messages you to confirm.</p>;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found = validateBooking(values);
    setErrors(found);
    setOffer(false);
    if (Object.keys(found).length) return setProblem("Please correct the highlighted details.");
    if (!consent) return setProblem("Please tick the box so the clinic may contact you.");
    setProblem("");
    setBusy(true);
    try {
      const response = await fetch("/api/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...values, consent, website }), signal: AbortSignal.timeout(20_000) });
      if (response.ok) return onSent();
      const data = (await response.json().catch(() => ({}))) as { error?: string; fields?: BookingErrors };
      setErrors(data.fields ?? {});
      setProblem(data.error || "We could not save your request just now.");
      setOffer(response.status !== 400);
    } catch {
      setProblem(friendlyError("We could not save your request just now. Please send it on WhatsApp or call."));
      setOffer(true);
    } finally {
      setBusy(false);
    }
  }

  const bind = (key: keyof BookingValues) => ({
    id: `${id}-${key}`,
    value: values[key],
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `${id}-${key}-error` : undefined,
    onChange: (e: { target: { value: string } }) => {
      setValues((v) => ({ ...v, [key]: e.target.value }));
      setErrors((current) => ({ ...current, [key]: undefined }));
      setOffer(false);
    },
    className: control,
  });

  const field = (key: keyof BookingValues, label: string, input: ReactNode) => (
    <div>
      <label htmlFor={`${id}-${key}`} className="text-sm font-semibold">{label}</label>
      {input}
      {errors[key] && <p id={`${id}-${key}-error`} className="mt-1 text-sm font-semibold text-red-800">{errors[key]}</p>}
    </div>
  );

  const today = clinicNow().isoDate;
  const message = () => [`Hello ${clinic.name}, I would like to request an appointment.`, ...bookingSummary(values).map(([k, v]) => `${k}: ${v}`)].join("\n");

  return (
    <form method="post" onSubmit={onSubmit} noValidate aria-label="Appointment request" className="grid gap-3 rounded-2xl border-2 border-leaf bg-white p-4">
      <p className="font-bold">Appointment request</p>
      {field("name", "Patient name", <input {...bind("name")} autoComplete="name" maxLength={80} />)}
      {field("phone", "Mobile number", <input {...bind("phone")} type="tel" inputMode="tel" autoComplete="tel" maxLength={20} />)}
      {field("service", "Treatment", <select {...bind("service")}><option value={notSure}>Not sure yet</option>{services.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}</select>)}
      {field("date", "Preferred date", <input {...bind("date")} type="date" min={today} max={addDays(today, booking.maxDaysAhead)} />)}
      {field("slot", "Time of day", <select {...bind("slot")}><option value="">Choose a time</option>{booking.slots.map((s) => <option key={s.id} value={s.id}>{slotLabel(s)}</option>)}</select>)}
      {field("notes", "Notes (optional)", <textarea {...bind("notes")} rows={2} maxLength={400} />)}
      <div className="hidden" aria-hidden="true"><label htmlFor={`${id}-website`}>Leave this empty</label><input id={`${id}-website`} tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></div>
      <label className="flex min-h-11 items-start gap-2 text-sm">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 shrink-0" />
        <span>The clinic may save these details and contact me. <Link href="/privacy" className="underline">Privacy notice</Link></span>
      </label>
      <p role="alert" className={problem ? "rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800" : "sr-only"}>{problem}</p>
      {offer && Object.keys(validateBooking(values)).length === 0 && (
        <div className="flex flex-wrap gap-2">
          <a href={whatsappHref(message())} target="_blank" rel="noopener noreferrer" className={buttonStyles.secondary}>Send on WhatsApp</a>
          <a href={telHref} className={buttonStyles.secondary}>Call {displayPhone}</a>
        </div>
      )}
      <button type="submit" disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>{busy ? "Sending…" : "Send request"}</button>
      <p className="text-xs text-slate-body">This is a request, not a confirmed booking. These details are not sent to the AI.</p>
    </form>
  );
}
