"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDate } from "@/lib/entries";
import { photoPath, signedUrlSeconds } from "@/lib/portal/cases";
import { checkXray, filterXrays, keepsOriginal, modalities, modalityLabels, xrayBucket, xrayFileError, type Modality, type Xray, type XrayValues } from "@/lib/portal/patients";
import type { Errors } from "@/lib/portal/portal";
import { friendlyError } from "@/lib/supabase/errors";
import { Alert, Field } from "../portal/Field";
import { buttonStyles } from "../ui";
import { prepareXray } from "./prepareXray";
import { todayInClinic } from "./today";
import { rows, useLoad } from "./useLoad";

const blank = (): XrayValues => ({ modality: "", tooth_region: "", notes: "", taken_on: todayInClinic() });

export function Xrays({ client, patientId, userId, admin }: { client: SupabaseClient; patientId: string; userId: string; admin: boolean }) {
  const { data, error, setError, load } = useLoad(useCallback(async () => {
    const list = await rows<Xray[]>(client.from("patient_xrays").select("*").eq("patient_id", patientId).order("taken_on", { ascending: false }).limit(200));
    if (!list.length) return [];
    const signed = await rows<{ path: string | null; signedUrl: string }[]>(client.storage.from(xrayBucket).createSignedUrls(list.map((x) => x.storage_path), signedUrlSeconds));
    return list.map((x) => ({ ...x, url: signed.find((s) => s.path === x.storage_path)?.signedUrl || null }));
  }, [client, patientId]));
  const [filter, setFilter] = useState<Modality | "all">("all");
  const [values, setValues] = useState(blank);
  const [errors, setErrors] = useState<Errors<XrayValues>>({});
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [inputKey, setInputKey] = useState(0);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const bind = (key: keyof XrayValues) => ({ value: values[key], onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value })) });

  // Ask for fresh links before the old ones expire.
  useEffect(() => {
    const timer = setInterval(load, (signedUrlSeconds - 30) * 1000);
    return () => clearInterval(timer);
  }, [load]);

  async function upload(event: FormEvent) {
    event.preventDefault();
    setNote("");
    const checked = checkXray(values, todayInClinic());
    setErrors(checked.ok ? {} : checked.errors);
    if (!file) return setFileError("Choose an image first.");
    if (fileError || !checked.ok) return;
    setBusy(true);
    setError("");
    try {
      const { blob, type } = await prepareXray(file, checked.value.modality);
      const path = photoPath(patientId, type);   // random name: the original may contain the patient's name
      const vault = client.storage.from(xrayBucket);
      const stored = await vault.upload(path, blob, { contentType: type, upsert: false });
      if (stored.error) throw new Error("The image was not uploaded. Check your access and try again.");
      const saved = await client.from("patient_xrays").insert({ patient_id: patientId, storage_path: path, ...checked.value }).select("id");
      if (saved.error) {
        await vault.remove([path]);   // do not leave a file without a record
        throw new Error("The image was not saved. Please try again.");
      }
      setFile(null);
      setValues(blank());
      setInputKey((k) => k + 1);
      setNote("Image uploaded.");
      load();
    } catch (problem) {
      setError(problem instanceof TypeError ? friendlyError("The image was not uploaded.") : (problem as Error).message);
    }
    setBusy(false);
  }

  async function remove(x: Xray) {
    if (!confirm("Delete this image? This cannot be undone.")) return;
    setNote("");
    try {
      // The file first: if that fails, the record stays so it can be tried again.
      const gone = await client.storage.from(xrayBucket).remove([x.storage_path]);
      if (gone.error) return setError("The image was not deleted. Please try again.");
      const { data: removed, error: failure } = await client.from("patient_xrays").delete().eq("id", x.id).select("id");
      if (failure || !removed?.length) return setError("The image record was not deleted. Please try again.");
      load();
    } catch {
      setError(friendlyError("The image was not deleted. Please try again."));
    }
  }

  const shown = filterXrays(data ?? [], filter);
  return (
    <section aria-labelledby="xrays-heading" className="space-y-4">
      <h2 id="xrays-heading" className="text-2xl font-bold">X-rays and images</h2>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-56"><Field label="Show">{(p) => <select {...p} value={filter} onChange={(e) => setFilter(e.target.value as Modality | "all")}><option value="all">All image types</option>{modalities.map((m) => <option key={m} value={m}>{modalityLabels[m]}</option>)}</select>}</Field></div>
        <button type="button" onClick={load} className={buttonStyles.secondary}>Refresh images</button>
      </div>
      <Alert message={error} />
      {!data ? !error && <p role="status">Loading images…</p> : shown.length === 0 ? <p>No images to show.</p> : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((x) => {
            const label = `${modalityLabels[x.modality]}${x.tooth_region ? `, ${x.tooth_region}` : ""}, ${formatDate(x.taken_on)}`;
            return (
              <li key={x.id} className="rounded-2xl border border-mint-200 p-3">
                {x.url ? (
                  <a href={x.url} target="_blank" rel="noreferrer" aria-label={`Open full size: ${label}`}>
                    {/* A private, expiring link: it must not pass through the image optimiser or its cache. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={x.url} alt={label} referrerPolicy="no-referrer" className="aspect-[4/3] w-full rounded-xl bg-navy object-contain" />
                  </a>
                ) : <p className="grid aspect-[4/3] place-items-center rounded-xl bg-mint-50 p-4 text-center">This image is not available.</p>}
                <p className="mt-2 break-words font-semibold">{label}</p>
                {x.notes && <p className="break-words text-sm">{x.notes}</p>}
                {(admin || x.uploaded_by === userId) && <button type="button" onClick={() => void remove(x)} aria-label={`Delete image: ${label}`} className="min-h-11 font-semibold text-red-800 underline">Delete image</button>}
              </li>
            );
          })}
        </ul>
      )}
      <form onSubmit={upload} noValidate autoComplete="off" aria-label="Upload an image" className="grid gap-4 rounded-2xl bg-mint-50 p-5 sm:grid-cols-2">
        <Field label="Image type" error={errors.modality}>{(p) => <select {...p} {...bind("modality")}><option value="">Choose</option>{modalities.map((m) => <option key={m} value={m}>{modalityLabels[m]}</option>)}</select>}</Field>
        <Field label="Image file (JPEG, PNG or WebP, up to 10 MB)" error={fileError}>
          {(p) => <input {...p} key={inputKey} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { const next = e.target.files?.[0] ?? null; setFile(next); setFileError(next ? (xrayFileError(next) ?? "") : ""); setNote(""); }} />}
        </Field>
        <Field label="Tooth or region (optional)" error={errors.tooth_region}>{(p) => <input {...p} {...bind("tooth_region")} maxLength={60} />}</Field>
        <Field label="Date taken" error={errors.taken_on}>{(p) => <input {...p} {...bind("taken_on")} type="date" max={todayInClinic()} />}</Field>
        <div className="sm:col-span-2"><Field label="Image notes (optional)" error={errors.notes}>{(p) => <input {...p} {...bind("notes")} maxLength={500} />}</Field></div>
        <p className="text-sm text-slate-body sm:col-span-2">{values.modality && keepsOriginal(values.modality as Modality) ? "This radiograph is stored exactly as exported, including any details hidden inside the file." : "Photos are re-saved to remove hidden details such as location. RVG, OPG and CBCT images are stored as exported."}</p>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>{busy ? "Uploading…" : "Upload image"}</button>
          <p role="status" className="font-semibold">{note}</p>
        </div>
      </form>
    </section>
  );
}
