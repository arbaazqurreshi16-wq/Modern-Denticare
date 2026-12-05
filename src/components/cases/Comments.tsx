"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDate } from "@/lib/entries";
import { checkComment, type CaseComment } from "@/lib/portal/cases";
import { friendlyError } from "@/lib/supabase/errors";
import { Alert, Field } from "../portal/Field";
import { buttonStyles } from "../ui";

export function Comments({ client, caseId, userId, admin }: { client: SupabaseClient; caseId: string; userId: string; admin: boolean }) {
  const [comments, setComments] = useState<CaseComment[] | null>(null);
  const [error, setError] = useState("");
  const [body, setBody] = useState("");
  const [bodyError, setBodyError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    const failed = () => setError(friendlyError("Could not load the discussion. Please try again."));
    void client.from("case_comments").select("*").eq("case_id", caseId).order("created_at").limit(500).then(({ data, error: failure }) => {
      if (failure) return failed();
      setError("");
      setComments(data as CaseComment[]);
    }, failed);
  }, [client, caseId]);

  useEffect(load, [load]);

  async function post(event: FormEvent) {
    event.preventDefault();
    const checked = checkComment(body);
    setBodyError(checked.ok ? "" : checked.error);
    if (!checked.ok) return;
    setBusy(true);
    try {
      const { error: failure } = await client.from("case_comments").insert({ case_id: caseId, body: checked.value }).select("id");
      if (failure) setError("Your comment was not posted. Check your access and try again.");
      else { setBody(""); load(); }
    } catch {
      setError(friendlyError("Your comment was not posted. Please try again."));
    }
    setBusy(false);
  }

  async function remove(id: string) {
    if (!confirm("Delete this comment?")) return;
    try {
      const { data, error: failure } = await client.from("case_comments").delete().eq("id", id).select("id");
      if (failure || !data?.length) setError("The comment was not deleted.");
      else load();
    } catch {
      setError(friendlyError("The comment was not deleted. Please try again."));
    }
  }

  return (
    <section aria-labelledby="discussion-heading" className="space-y-4">
      <h2 id="discussion-heading" className="text-2xl font-bold">Discussion</h2>
      <Alert message={error} />
      {!comments ? !error && <p role="status">Loading discussion…</p> : comments.length === 0 ? <p>No comments yet.</p> : (
        <ul className="space-y-3">
          {comments.map((c) => (
            <li key={c.id} className="rounded-2xl border border-mint-200 p-4">
              <p className="text-sm font-bold">{c.author_name} <span className="font-normal text-slate-body">· {formatDate(c.created_at)}</span></p>
              <p className="mt-1 whitespace-pre-wrap break-words">{c.body}</p>
              {(c.author_id === userId || admin) && <button type="button" onClick={() => void remove(c.id)} aria-label={`Delete comment by ${c.author_name}`} className="min-h-11 font-semibold text-red-800 underline">Delete</button>}
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={load} className={buttonStyles.secondary}>Refresh discussion</button>
      <form onSubmit={post} noValidate aria-label="Add a comment" className="space-y-3">
        <Field label="Your comment (no patient names or numbers)" error={bodyError}>{(p) => <textarea {...p} value={body} onChange={(e) => setBody(e.target.value)} rows={4} maxLength={2000} />}</Field>
        <button type="submit" disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>{busy ? "Posting…" : "Post comment"}</button>
      </form>
    </section>
  );
}
