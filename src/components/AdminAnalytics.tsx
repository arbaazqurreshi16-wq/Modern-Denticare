"use client";

import { useEffect, useState } from "react";
import {
  collectPages, costAssumptions, formatCount, formatEstimatedTokens, formatEstimatedUsd, formatMs, formatShare, formatTopic,
  modeLabels, modes, noData, summarise, type AnalyticsRow, type Summary,
} from "@/lib/ayan/stats";
import { friendlyError } from "@/lib/supabase/errors";
import { useAdmin } from "@/lib/supabase/useAdmin";
import { ButtonLink, buttonStyles } from "./ui";
import { SetupNotice } from "./SetupNotice";

const ranges = [7, 30, 90] as const;
const maxRows = 10_000;

type Result = { key: string } & ({ ok: true; summary: Summary; total: number | null } | { ok: false });

function Card({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-2xl border border-mint-200 bg-white p-5">
      <dt className="text-sm font-semibold text-slate-body">{label}</dt>
      <dd className="mt-2 break-words text-2xl font-bold">{value}</dd>
      {note && <dd className="mt-1 text-sm text-slate-body">{note}</dd>}
    </div>
  );
}

/** A table with a decorative bar. The numbers carry the meaning. */
function CountTable({ title, column, rows }: { title: string; column: string; rows: { label: string; count: number }[] }) {
  const largest = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="rounded-2xl border border-mint-200 bg-white p-5">
      <h2 className="text-xl font-bold">{title}</h2>
      {rows.length === 0 ? <p className="mt-3 text-slate-body">{noData}</p> : (
        <table className="mt-3 w-full table-fixed text-left">
          <caption className="sr-only">{title}</caption>
          <thead><tr className="text-sm text-slate-body"><th scope="col" className="py-2 font-semibold">{column}</th><th scope="col" className="w-20 py-2 text-right font-semibold">Answers</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-mint-200">
                <th scope="row" className="py-3 pr-3 font-medium">
                  <span className="break-words">{r.label}</span>
                  <span aria-hidden className="mt-1 block h-2 rounded-full bg-mint-100"><span className="block h-2 rounded-full bg-leaf" style={{ width: `${(r.count / largest) * 100}%` }} /></span>
                </th>
                <td className="py-3 text-right font-semibold tabular-nums">{formatCount(r.count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Report({ summary: s, total }: { summary: Summary; total: number | null }) {
  const partial = total !== null && total > s.events;
  return (
    <div className="space-y-8">
      {partial && (
        <p className="rounded-xl border-2 border-amber-600 bg-amber-50 p-4 font-semibold">
          Only the total covers all {formatCount(total)} events. Other figures use the newest {formatCount(s.events)}.
        </p>
      )}
      {(total ?? s.events) === 0 && <p className="text-lg">No chat events in this period.</p>}

      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card label="Chat events" value={formatCount(total ?? s.events)} note="Answered messages that were logged" />
        <Card label="Average response time" value={formatMs(s.latency.averageMs)} note={s.latency.samples ? `From ${formatCount(s.latency.samples)} timed answers` : undefined} />
        <Card label="95th percentile response time" value={formatMs(s.latency.p95Ms)} note="95% of timed answers were this fast or faster" />
        <Card label="No clinic match" value={formatShare(s.noMatch)} />
        <Card label="AI failed, keyword reply used" value={formatShare(s.fallback)} />
        <Card label="Visitor ratings" value={s.feedback ? `${formatCount(s.feedback.up)} up, ${formatCount(s.feedback.down)} down` : noData} />
      </dl>

      <section aria-labelledby="estimate-title" className="rounded-2xl bg-mint-50 p-5">
        <h2 id="estimate-title" className="text-xl font-bold">Estimated AI usage and cost</h2>
        <p className="mt-2 text-slate-body">
          These are estimates, not measurements or a bill. Token counts are not recorded. Each AI answer is assumed to use {formatCount(costAssumptions.inputTokensPerAnswer)} input and {formatCount(costAssumptions.outputTokensPerAnswer)} output tokens on {costAssumptions.model}, at US${costAssumptions.usdPerMillionInput.toFixed(2)} and US${costAssumptions.usdPerMillionOutput.toFixed(2)} per million. Failed AI attempts are left out. Check your AI provider account for actual charges.
        </p>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card label="AI answers counted" value={formatCount(s.estimate?.aiAnswers)} />
          <Card label="Estimated input tokens" value={formatEstimatedTokens(s.estimate?.inputTokens)} />
          <Card label="Estimated output tokens" value={formatEstimatedTokens(s.estimate?.outputTokens)} />
          <Card label="Estimated cost" value={formatEstimatedUsd(s.estimate?.costUsd)} />
        </dl>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <CountTable title="Top topics" column="Topic" rows={s.topics.map((t) => ({ label: formatTopic(t.topic), count: t.count }))} />
        <CountTable title="How messages were answered" column="Answer type" rows={s.modes ? modes.map((m) => ({ label: modeLabels[m], count: s.modes![m] })) : []} />
      </div>
    </div>
  );
}

export function AdminAnalytics() {
  const { user, client, admin } = useAdmin();
  const [days, setDays] = useState<(typeof ranges)[number]>(30);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const key = `${days}-${attempt}`;

  useEffect(() => {
    if (!client || !admin) return;
    let stale = false;
    const until = new Date();
    const since = new Date(until.getTime() - days * 86_400_000);
    collectPages(async (from, to) => {
      // `*` rather than named columns, so a database without a newer column still loads.
      const { data, error, count } = await client.from("ayan_analytics").select("*", { count: "exact" })
        .gte("created_at", since.toISOString()).lte("created_at", until.toISOString())
        .order("created_at", { ascending: false }).range(from, to);
      if (error) throw new Error(error.message);
      return { rows: (data ?? []) as AnalyticsRow[], total: count };
    }, { max: maxRows }).then(
      ({ rows, total }) => { if (!stale) setResult({ key, ok: true, summary: summarise(rows), total }); },
      () => { if (!stale) setResult({ key, ok: false }); },
    );
    return () => { stale = true; };
  }, [client, admin, days, key]);

  if (!client) return <SetupNotice />;
  if (user === undefined) return <p role="status">Loading…</p>;
  if (!user) return <ButtonLink href="/login">Log in</ButtonLink>;
  if (admin === null) return <p role="status">Checking access…</p>;
  if (!admin) return <p className="text-lg">This page is only for the clinic team.</p>;

  const current = result?.key === key ? result : null;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Period" className="flex flex-wrap gap-2">
          {ranges.map((r) => (
            <button key={r} type="button" aria-pressed={days === r} onClick={() => setDays(r)} className={days === r ? buttonStyles.primary : buttonStyles.secondary}>{r} days</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className={buttonStyles.secondary}>Refresh</button>
          <ButtonLink href="/admin/reviews" variant="secondary">Approve reviews</ButtonLink>
        </div>
      </div>
      {!current && <p role="status">Loading figures…</p>}
      {current && !current.ok && <p role="alert" className="rounded-xl bg-red-50 p-4 font-semibold text-red-800">{friendlyError("Could not load the figures. Please try Refresh.")}</p>}
      {current?.ok && <Report summary={current.summary} total={current.total} />}
    </div>
  );
}
