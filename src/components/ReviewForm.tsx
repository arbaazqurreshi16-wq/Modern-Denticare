"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { entryLimits, formatDate, type Entry } from "@/lib/entries";
import { getBrowserClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/supabase/errors";
import { useUser } from "@/lib/supabase/session";
import { buttonStyles } from "./ui";
import { SetupNotice } from "./SetupNotice";
import { Stars } from "./ReviewList";

const control = "mt-1 min-h-12 w-full rounded-xl border border-slate-500 bg-white px-4 py-2 font-normal";
const statusText = { pending: "Waiting for the clinic to approve", approved: "Published", rejected: "Not published" } as const;

export function ReviewForm() {
  const user = useUser();
  const client = getBrowserClient();
  const uid = user?.id;
  const [mine, setMine] = useState<Entry[]>([]);
  const [kind, setKind] = useState<"review" | "comment">("review");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => {
    if (!client || !uid) return;
    void client.from("entries").select("id,kind,rating,display_name,body,status,created_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(20)
      .then(({ data }) => setMine((data ?? []) as Entry[]), () => undefined);
  }, [client, uid]);

  useEffect(reload, [reload]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const name = String(form.get("name") ?? "").trim();
    const body = String(form.get("body") ?? "").trim();
    const rating = Number(form.get("rating"));
    if (!name) return setError("Please enter the name to show.");
    if (kind === "review" && !(rating >= 1 && rating <= 5)) return setError("Please choose a star rating.");
    if (body.length < entryLimits.body.min) return setError(`Please write at least ${entryLimits.body.min} characters.`);
    // Hidden field that people never see. Only automated spam fills it in.
    if (String(form.get("website") ?? "")) return setSent(true);
    setError(""); setBusy(true);
    let failed = false;
    try {
      const { error: failure } = await client.from("entries").insert({ user_id: uid ?? null, kind, rating: kind === "review" ? rating : null, display_name: name, body });
      failed = Boolean(failure);
    } catch {
      failed = true;
    }
    setBusy(false);
    if (failed) return setError(friendlyError("Could not send. Please try again in a moment."));
    setSent(true);
    formElement.reset();
    reload();
  }

  if (!client) return <SetupNotice />;
  if (user === undefined) return <p role="status">Loading…</p>;
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <form onSubmit={onSubmit} noValidate onChange={() => setSent(false)} className="grid content-start gap-5">
        <fieldset className="flex gap-6"><legend className="font-semibold">I want to leave a</legend>
          {(["review", "comment"] as const).map((k) => (
            <label key={k} className="flex min-h-11 items-center gap-2"><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} className="size-5" />{k === "review" ? "Review (with stars)" : "Comment"}</label>
          ))}
        </fieldset>
        {kind === "review" && (
          <div><label htmlFor="rating" className="font-semibold">Rating</label>
            <select id="rating" name="rating" defaultValue="" className={control}><option value="">Choose</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} out of 5</option>)}</select></div>
        )}
        <div><label htmlFor="name" className="font-semibold">Name to show</label>
          <input id="name" name="name" defaultValue={String(user?.user_metadata?.full_name ?? "")} maxLength={entryLimits.name} className={control} /></div>
        <div><label htmlFor="body" className="font-semibold">Your {kind}</label>
          <textarea id="body" name="body" rows={5} maxLength={entryLimits.body.max} className={control} /></div>
        <div className="hidden" aria-hidden="true"><label htmlFor="website">Leave this empty</label><input id="website" name="website" tabIndex={-1} autoComplete="off" /></div>
        <p className="text-sm text-slate-body">No account needed. Please do not include phone numbers, addresses or private medical details. The clinic reads each one before it is published, and may decline posts that are off topic or unkind.</p>
        <p role="alert" className={error ? "rounded-xl bg-red-50 p-4 font-semibold text-red-800" : "sr-only"}>{error}</p>
        <p role="status" className={sent ? "rounded-xl bg-mint-100 p-4 font-semibold" : "sr-only"}>{sent ? "Thank you! It will appear on this page after the clinic approves it." : ""}</p>
        <button type="submit" disabled={busy} className={`${buttonStyles.primary} disabled:opacity-60`}>{busy ? "Sending…" : "Send for approval"}</button>
      </form>
      {user && <div>
        <h3 className="text-xl font-bold">Your submissions</h3>
        {mine.length === 0 ? <p className="mt-3 text-slate-body">Nothing yet.</p> : (
          <ul className="mt-4 space-y-3">
            {mine.map((e) => (
              <li key={e.id} className="rounded-2xl border border-mint-200 p-4">
                {e.rating ? <Stars rating={e.rating} /> : <span className="text-sm font-bold text-leaf">Comment</span>}
                <p className="mt-2 whitespace-pre-wrap break-words">{e.body}</p>
                <p className="mt-2 text-sm font-semibold">{statusText[e.status]} · {formatDate(e.created_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </div>}
    </div>
  );
}
