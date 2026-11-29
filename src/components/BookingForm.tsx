"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ClipboardCheck, MessageCircle, Phone } from "lucide-react";
import { booking, clinic, locations, services } from "@/data/clinic";
import { addDays, bookingSummary, notSure, slotLabel, validateBooking, type BookingErrors, type BookingValues } from "@/lib/booking";
import { clinicNow } from "@/lib/hours";
import { displayPhone, telHref, whatsappHref } from "@/lib/links";
import { buttonStyles } from "./ui";

const control = "mt-1 min-h-12 w-full rounded-xl border border-slate-500 bg-white px-4 py-2 font-normal aria-[invalid=true]:border-2 aria-[invalid=true]:border-red-700";
const order: (keyof BookingValues)[] = ["name", "phone", "branch", "service", "date", "slot", "notes"];

function Field({ id, label, error, wide, children }: { id: string; label: string; error?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <label htmlFor={id} className="font-semibold">{label}</label>
      {children}
      {error && <p id={`${id}-error`} className="mt-1 text-sm font-semibold text-red-800">{error}</p>}
    </div>
  );
}

export function BookingForm({ initialService }: { initialService: string }) {
  const [values, setValues] = useState<BookingValues>({
    name: "", phone: "", branch: locations.length === 1 ? locations[0].id : "",
    service: initialService, date: "", slot: "", notes: "",
  });
  const [errors, setErrors] = useState<BookingErrors>({});
  const [ready, setReady] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const edited = useRef(false);

  useEffect(() => {
    if (ready) heading.current?.focus();
    else if (edited.current) document.getElementById("name")?.focus();
  }, [ready]);

  const bind = (key: keyof BookingValues) => ({
    id: key,
    name: key,
    value: values[key],
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `${key}-error` : undefined,
    onChange: (e: { target: { value: string } }) => {
      setValues((v) => ({ ...v, [key]: e.target.value }));
      setErrors((current) => ({ ...current, [key]: undefined }));
    },
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validateBooking(values);
    setErrors(found);
    const first = order.find((key) => found[key]);
    if (first) {
      const target = event.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`);
      target?.focus();
      return;
    }
    setReady(true);
  }

  if (ready) {
    const rows = bookingSummary(values);
    const message = [`Hello ${clinic.name}, I would like to request an appointment.`, ...rows.map(([k, v]) => `${k}: ${v}`)].join("\n");
    return (
      <section aria-labelledby="ready-title" className="rounded-2xl border-2 border-leaf bg-mint-50 p-5 sm:p-8">
        <ClipboardCheck aria-hidden className="size-10 text-leaf" />
        <h2 id="ready-title" ref={heading} tabIndex={-1} className="mt-3 text-2xl font-bold">Your request is ready to send</h2>
        <p className="mt-2 font-semibold">It has not been sent yet, and no appointment is booked until the clinic confirms it.</p>
        <dl className="mt-5 divide-y divide-mint-200 rounded-xl bg-white px-4">
          {rows.map(([label, value]) => (
            <div key={label} className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]">
              <dt className="text-slate-body">{label}</dt>
              <dd className="whitespace-pre-wrap break-words font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <a href={whatsappHref(message)} target="_blank" rel="noopener noreferrer" className={buttonStyles.primary}>
            <MessageCircle aria-hidden className="size-5" /> Send on WhatsApp
          </a>
          <a href={telHref} className={buttonStyles.secondary}><Phone aria-hidden className="size-5" /> Call {displayPhone}</a>
          <button type="button" onClick={() => { edited.current = true; setReady(false); }} className={buttonStyles.secondary}>Edit details</button>
        </div>
        <p className="mt-4 text-slate-body">WhatsApp opens with your details filled in. Press send there. No WhatsApp? Call and read out the details above.</p>
      </section>
    );
  }

  const count = Object.values(errors).filter(Boolean).length;
  const today = clinicNow().isoDate;

  return (
    <form method="post" onSubmit={onSubmit} noValidate className="grid content-start gap-5 sm:grid-cols-2">
      <p role="alert" className={count ? "rounded-xl bg-red-50 p-4 font-semibold text-red-800 sm:col-span-2" : "sr-only"}>
        {count ? `Please correct ${count} ${count === 1 ? "field" : "fields"} below.` : ""}
      </p>
      <Field id="name" label="Patient name" error={errors.name}>
        <input {...bind("name")} required autoComplete="name" maxLength={80} className={control} />
      </Field>
      <Field id="phone" label="Mobile number" error={errors.phone}>
        <input {...bind("phone")} required type="tel" inputMode="tel" autoComplete="tel" maxLength={20} className={control} />
      </Field>
      {locations.length > 1 && (
        <Field id="branch" label="Preferred clinic" error={errors.branch} wide>
          <select {...bind("branch")} required className={control}>
            <option value="">Choose a clinic</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </Field>
      )}
      <Field id="service" label="Preferred treatment" error={errors.service} wide>
        <select {...bind("service")} required className={control}>
          <option value="">Choose a treatment</option>
          <option value={notSure}>Not sure yet</option>
          {services.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
        </select>
      </Field>
      <Field id="date" label="Preferred date" error={errors.date}>
        {/* min and max are set after load so the server and browser never disagree about "today". */}
        <input {...bind("date")} required type="date" className={control} suppressHydrationWarning min={today} max={addDays(today, booking.maxDaysAhead)} />
      </Field>
      <Field id="slot" label="Preferred time of day" error={errors.slot}>
        <select {...bind("slot")} required className={control}>
          <option value="">Choose a time</option>
          {booking.slots.map((s) => <option key={s.id} value={s.id}>{slotLabel(s)}</option>)}
        </select>
      </Field>
      <Field id="notes" label="Notes (optional)" error={errors.notes} wide>
        <textarea {...bind("notes")} rows={3} maxLength={400} className={control} />
      </Field>
      <button type="submit" className={`${buttonStyles.primary} sm:col-span-2`}>Review my request</button>
      <p className="text-sm text-slate-body sm:col-span-2">This website does not store your details. They are shared only if you send them to the clinic.</p>
      <noscript><p className="font-semibold sm:col-span-2">This form needs JavaScript. Please call {displayPhone}.</p></noscript>
    </form>
  );
}
