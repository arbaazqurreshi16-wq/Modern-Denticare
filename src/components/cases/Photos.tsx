"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkCaption, maxPhotosPerCase, photoBucket, photoFileError, photoPath, signedUrlSeconds, type CasePhoto } from "@/lib/portal/cases";
import { friendlyError } from "@/lib/supabase/errors";
import { Alert, Field } from "../portal/Field";
import { buttonStyles } from "../ui";
import { preparePhoto } from "./prepare";
import { PrivacyReminder } from "./PrivacyReminder";

type Shown = CasePhoto & { url: string | null };

export function Photos({ client, caseId, manage }: { client: SupabaseClient; caseId: string; manage: boolean }) {
  const [photos, setPhotos] = useState<Shown[] | null>(null);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [caption, setCaption] = useState("");
  const [captionError, setCaptionError] = useState("");
  const [inputKey, setInputKey] = useState(0);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    const failed = () => setError(friendlyError("Could not load the photos. Please try again."));
    void (async () => {
      const { data, error: failure } = await client.from("case_photos").select("*").eq("case_id", caseId).order("created_at");
      if (failure) return failed();
      const rows = data as CasePhoto[];
      let urls: (string | null)[] = [];
      if (rows.length) {
        const signed = await client.storage.from(photoBucket).createSignedUrls(rows.map((r) => r.storage_path), signedUrlSeconds);
        if (signed.error) return failed();
        urls = rows.map((r) => signed.data.find((s) => s.path === r.storage_path)?.signedUrl || null);
      }
      setError("");
      setPhotos(rows.map((r, i) => ({ ...r, url: urls[i] })));
    })().catch(failed);
  }, [client, caseId]);

  useEffect(() => {
    load();
    // Ask for fresh links before the old ones expire.
    const timer = setInterval(load, (signedUrlSeconds - 30) * 1000);
    return () => clearInterval(timer);
  }, [load]);

  async function upload(event: FormEvent) {
    event.preventDefault();
    setNote("");
    const text = checkCaption(caption);
    setCaptionError(text.ok ? "" : text.error);
    if (!file) return setFileError("Choose a photo first.");
    if (fileError || !text.ok) return;
    setBusy(true);
    setError("");
    try {
      const { blob, type } = await preparePhoto(file);
      const path = photoPath(caseId, type);
      const bucket = client.storage.from(photoBucket);
      const stored = await bucket.upload(path, blob, { contentType: type, upsert: false });
      if (stored.error) throw new Error("The photo was not uploaded. Check your access and try again.");
      const saved = await client.from("case_photos").insert({ case_id: caseId, storage_path: path, caption: text.value }).select("id");
      if (saved.error) {
        await bucket.remove([path]);   // do not leave a file without a record
        throw new Error(saved.error.message.includes("case_photo_limit") ? `A case can hold ${maxPhotosPerCase} photos.` : "The photo was not saved. Please try again.");
      }
      setFile(null);
      setCaption("");
      setInputKey((k) => k + 1);
      setNote("Photo uploaded.");
      load();
    } catch (problem) {
      setError(problem instanceof TypeError ? friendlyError("The photo was not uploaded.") : (problem as Error).message);
    }
    setBusy(false);
  }

  async function remove(photo: CasePhoto) {
    if (!confirm("Delete this photo?")) return;
    setNote("");
    try {
      // The file first: if that fails, the record stays so it can be tried again.
      const gone = await client.storage.from(photoBucket).remove([photo.storage_path]);
      if (gone.error) return setError("The photo was not deleted. Please try again.");
      const { data, error: failure } = await client.from("case_photos").delete().eq("id", photo.id).select("id");
      if (failure || !data?.length) return setError("The photo record was not deleted. Please try again.");
      load();
    } catch {
      setError(friendlyError("The photo was not deleted. Please try again."));
    }
  }

  const full = (photos?.length ?? 0) >= maxPhotosPerCase;
  return (
    <section aria-labelledby="photos-heading" className="space-y-4">
      <h2 id="photos-heading" className="text-2xl font-bold">Photos</h2>
      <Alert message={error} />
      {!photos ? !error && <p role="status">Loading photos…</p> : photos.length === 0 ? <p>No photos yet.</p> : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((p, i) => {
            const label = p.caption || `Case photo ${i + 1}`;
            return (
              <li key={p.id} className="rounded-2xl border border-mint-200 p-3">
                {p.url ? (
                  <a href={p.url} target="_blank" rel="noreferrer" aria-label={`Open full size: ${label}`}>
                    {/* A private, expiring link: it must not pass through the image optimiser or its cache. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt={label} referrerPolicy="no-referrer" className="aspect-[4/3] w-full rounded-xl bg-mint-50 object-contain" />
                  </a>
                ) : <p className="grid aspect-[4/3] place-items-center rounded-xl bg-mint-50 p-4 text-center">This photo is not available.</p>}
                <p className="mt-2 break-words">{label}</p>
                {manage && <button type="button" onClick={() => void remove(p)} aria-label={`Delete photo: ${label}`} className="min-h-11 font-semibold text-red-800 underline">Delete photo</button>}
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" onClick={load} className={buttonStyles.secondary}>Refresh photos</button>
      {manage && (full ? <p>This case has the maximum of {maxPhotosPerCase} photos.</p> : (
        <form onSubmit={upload} noValidate aria-label="Upload a photo" className="grid gap-4 rounded-2xl bg-mint-50 p-5 sm:grid-cols-2">
          <div className="sm:col-span-2"><PrivacyReminder /></div>
          <Field label="Photo (JPEG, PNG or WebP, up to 5 MB)" error={fileError}>
            {(p) => <input {...p} key={inputKey} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { const next = e.target.files?.[0] ?? null; setFile(next); setFileError(next ? (photoFileError(next) ?? "") : ""); setNote(""); }} />}
          </Field>
          <Field label="Caption (optional)" error={captionError}>{(p) => <input {...p} value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={200} />}</Field>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <button type="submit" disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>{busy ? "Uploading…" : "Upload photo"}</button>
            <p role="status" className="font-semibold">{note}</p>
          </div>
        </form>
      ))}
    </section>
  );
}
