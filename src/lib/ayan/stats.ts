/**
 * Aggregation and formatting for the admin analytics page. Pure functions, no network.
 * Rows are treated as untrusted: a column may be missing or null (older database), and a figure
 * with nothing to base it on is `null`, shown as "No data".
 */
import { services } from "@/data/clinic";

export type AnalyticsRow = Record<string, unknown>;

export const noData = "No data";

/** `ayan_analytics` stores no token counts, so cost rests on these assumptions. Edit them if the model changes. */
export const costAssumptions = {
  model: "Claude Haiku 5.5",
  inputTokensPerAnswer: 2500,
  outputTokensPerAnswer: 200,
  /** US dollars per million tokens, for prompts up to 100K tokens. */
  usdPerMillionInput: 0.1,
  usdPerMillionOutput: 0.5,
};

export const modes = ["ai", "basic", "urgent"] as const;
export const modeLabels: Record<(typeof modes)[number], string> = { ai: "AI answer", basic: "Keyword reply", urgent: "Urgent advice" };

export interface Share { count: number; of: number }

export interface Summary {
  events: number;
  latency: { samples: number; averageMs: number | null; p95Ms: number | null };
  modes: Record<(typeof modes)[number], number> | null;
  noMatch: Share | null;
  fallback: Share | null;
  feedback: { up: number; down: number } | null;
  topics: { topic: string; count: number }[];
  estimate: { aiAnswers: number; inputTokens: number; outputTokens: number; costUsd: number } | null;
}

const isLatency = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

/** Nearest-rank percentile: the smallest value that at least `p` percent of values do not exceed. */
export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length, Math.max(1, Math.ceil((p / 100) * sorted.length))) - 1];
}

/** How many rows are true, out of those that have a true/false value at all. */
function share(rows: AnalyticsRow[], column: string): Share | null {
  const values = rows.map((r) => r[column]).filter((v) => typeof v === "boolean");
  return values.length ? { count: values.filter(Boolean).length, of: values.length } : null;
}

export function summarise(rows: AnalyticsRow[], topLimit = 8): Summary {
  const latencies = rows.map((r) => r.latency_ms).filter(isLatency);

  const known = rows.flatMap((r) => modes.filter((m) => m === r.mode));
  const byMode = known.length ? { ai: 0, basic: 0, urgent: 0 } : null;
  if (byMode) known.forEach((m) => byMode[m]++);

  const ratings = rows.map((r) => r.feedback).filter((v) => v === 1 || v === -1);

  const counts = new Map<string, number>();
  for (const { topics } of rows) {
    if (!Array.isArray(topics)) continue;
    // A topic counts once per answer.
    new Set(topics.filter((t): t is string => typeof t === "string" && t.trim() !== "")).forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1));
  }

  const { inputTokensPerAnswer, outputTokensPerAnswer, usdPerMillionInput, usdPerMillionOutput } = costAssumptions;
  const inputTokens = (byMode?.ai ?? 0) * inputTokensPerAnswer;
  const outputTokens = (byMode?.ai ?? 0) * outputTokensPerAnswer;

  return {
    events: rows.length,
    latency: {
      samples: latencies.length,
      averageMs: latencies.length ? latencies.reduce((a, b) => a + b, 0) / latencies.length : null,
      p95Ms: percentile(latencies, 95),
    },
    modes: byMode,
    noMatch: share(rows, "no_match"),
    fallback: share(rows, "fallback"),
    feedback: ratings.length ? { up: ratings.filter((v) => v === 1).length, down: ratings.filter((v) => v === -1).length } : null,
    topics: [...counts]
      .map(([topic, count]) => ({ topic, count }))
      .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic))
      .slice(0, topLimit),
    estimate: byMode
      ? { aiAnswers: byMode.ai, inputTokens, outputTokens, costUsd: (inputTokens * usdPerMillionInput + outputTokens * usdPerMillionOutput) / 1_000_000 }
      : null,
  };
}

const present = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n);

export const formatCount = (n: number | null | undefined) => (present(n) ? n.toLocaleString("en-IN") : noData);

export function formatMs(ms: number | null | undefined) {
  if (!present(ms)) return noData;
  return Math.round(ms) < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

export function formatShare(s: Share | null) {
  return s && s.of > 0 ? `${Math.round((s.count / s.of) * 100)}% (${formatCount(s.count)} of ${formatCount(s.of)})` : noData;
}

/** Marked "approx." so an estimate is never mistaken for a bill. */
export function formatEstimatedUsd(usd: number | null | undefined) {
  if (!present(usd)) return noData;
  if (usd > 0 && usd < 0.0001) return "under US$0.0001";
  return `approx. US$${usd.toFixed(usd > 0 && usd < 1 ? 4 : 2)}`;
}

export const formatEstimatedTokens = (n: number | null | undefined) => (present(n) ? `approx. ${formatCount(n)}` : noData);

const topicNames: Record<string, string> = {
  booking: "Booking", "clinic-info": "Clinic information", pricing: "Pricing", tips: "Tooth tips", treatments: "Treatment list",
  greeting: "Greeting", urgent: "Urgent advice", hours: "Opening hours", dentist: "Our dentist",
};

export function formatTopic(topic: string) {
  if (/^faq\d+$/.test(topic)) return `FAQ ${Number(topic.slice(3)) + 1}`;
  return services.find((s) => s.slug === topic)?.name ?? topicNames[topic] ?? topic;
}

export interface Page { rows: AnalyticsRow[]; total: number | null }

/** Reads pages until everything (or `max` rows) has arrived. Works whatever page size the server allows. */
export async function collectPages(fetchPage: (from: number, to: number) => Promise<Page>, { pageSize = 1000, max = 10_000 } = {}): Promise<Page> {
  const rows: AnalyticsRow[] = [];
  let total: number | null = null;
  while (rows.length < Math.min(max, total ?? max)) {
    const page = await fetchPage(rows.length, Math.min(rows.length + pageSize, max) - 1);
    total ??= page.total;
    rows.push(...page.rows);
    if (!page.rows.length || (total === null && page.rows.length < pageSize)) break;
  }
  return { rows: rows.slice(0, max), total };
}
