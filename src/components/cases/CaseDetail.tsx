"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDate } from "@/lib/entries";
import { photoBucket, type ClinicalCase } from "@/lib/portal/cases";
import { friendlyError } from "@/lib/supabase/errors";
import { DoctorGate } from "../portal/DoctorGate";
import { Alert } from "../portal/Field";
import { ButtonLink, buttonStyles } from "../ui";
import { Comments } from "./Comments";
import { Photos } from "./Photos";

function Detail({ client, id, userId, admin }: { client: SupabaseClient; id: string; userId: string; admin: boolean }) {
  const router = useRouter();
  const [record, setRecord] = useState<ClinicalCase | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    const failed = () => setError(friendlyError("Could not load the case. Please try again."));
    void client.from("clinical_cases").select("*").eq("id", id).maybeSingle().then(({ data, error: failure }) => {
      if (failure) return failed();
      setError("");
      setRecord(data as ClinicalCase | null);
    }, failed);
  }, [client, id]);

  useEffect(load, [load]);

  async function setStatus(status: ClinicalCase["status"]) {
    setBusy(true);
    try {
      const { data, error: failure } = await client.from("clinical_cases").update({ status }).eq("id", id).select("id");
      if (failure || !data?.length) setError("The status was not changed.");
      else load();
    } catch {
      setError(friendlyError("The status was not changed. Please try again."));
    }
    setBusy(false);
  }

  async function removeCase() {
    if (!confirm("Delete this case with all its photos and comments? This cannot be undone.")) return;
    setBusy(true);
    const failed = () => { setError(friendlyError("The case was not deleted. Please try again.")); setBusy(false); };
    try {
      // Photo files are not removed by deleting database rows, so remove them first.
      const photos = await client.from("case_photos").select("storage_path").eq("case_id", id);
      if (photos.error) return failed();
      if (photos.data.length && (await client.storage.from(photoBucket).remove(photos.data.map((p) => p.storage_path as string))).error) return failed();
      const { data, error: failure } = await client.from("clinical_cases").delete().eq("id", id).select("id");
      if (failure || !data?.length) return failed();
      router.push("/doctor/cases");
    } catch {
      failed();
    }
  }

  const manage = record ? admin || record.author_id === userId : false;
  return (
    <div className="space-y-8">
      <ButtonLink href="/doctor/cases" variant="secondary">All cases</ButtonLink>
      <Alert message={error} />
      {record === undefined && !error && <p role="status">Loading case…</p>}
      {record === null && <p>This case was not found. It may have been deleted.</p>}
      {record && (
        <>
          <section aria-labelledby="case-heading" className="space-y-3">
            <p className="text-sm font-bold capitalize text-leaf">{record.status} · {record.patient_age_sex}</p>
            <h2 id="case-heading" className="break-words text-3xl font-bold">{record.title}</h2>
            <p className="text-sm text-slate-body">{record.author_name} · {formatDate(record.created_at)}</p>
            <h3 className="font-bold">Chief complaint</h3>
            <p className="break-words">{record.chief_complaint}</p>
            {record.clinical_notes && <><h3 className="font-bold">Clinical notes</h3><p className="max-w-3xl whitespace-pre-wrap break-words">{record.clinical_notes}</p></>}
            {manage && (
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => void setStatus(record.status === "open" ? "resolved" : "open")} className={buttonStyles.secondary}>{record.status === "open" ? "Mark resolved" : "Reopen case"}</button>
                <button type="button" disabled={busy} onClick={() => void removeCase()} className="min-h-11 px-3 font-semibold text-red-800 underline">Delete case</button>
              </div>
            )}
          </section>
          <Photos client={client} caseId={id} manage={manage} />
          <Comments client={client} caseId={id} userId={userId} admin={admin} />
        </>
      )}
    </div>
  );
}

export function CaseDetail({ id }: { id: string }) {
  return <DoctorGate>{({ client, user, admin }) => <Detail key={id} client={client} id={id} userId={user.id} admin={admin} />}</DoctorGate>;
}
