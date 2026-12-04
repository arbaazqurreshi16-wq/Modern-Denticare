import "server-only";
import { getPublicClient } from "@/lib/supabase/server";
import type { ChatReply } from "./types";

export interface ChatTelemetry {
  mode: ChatReply["mode"];
  latencyMs: number;
  /** Clinic content used for the answer, e.g. "root-canal-treatment", "faq", "clinic-info". */
  topics: string[];
  /** True when no clinic knowledge matched the question. */
  noMatch: boolean;
  /** True when the AI service was skipped or failed and a keyword reply was used. */
  fallback: boolean;
}

const withTimeout = <T,>(work: PromiseLike<T>, ms: number) =>
  Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);

/**
 * Writes one structured log line and, if Supabase is configured, one `ayan_analytics` row.
 * Stores no message text and no user identity. Never throws; returns the row id or null.
 */
export async function logChat(t: ChatTelemetry): Promise<string | null> {
  console.log(JSON.stringify({ evt: "ayan.chat", ...t }));
  const client = getPublicClient();
  if (!client) return null;
  try {
    const { data, error } = await withTimeout(
      client.rpc("ayan_log", { p_mode: t.mode, p_latency_ms: Math.round(t.latencyMs), p_topics: t.topics.slice(0, 8), p_no_match: t.noMatch, p_fallback: t.fallback }),
      1500,
    );
    if (error) throw new Error(error.message);
    return typeof data === "string" ? data : null;
  } catch (error) {
    console.error("ayan analytics skipped:", error instanceof Error ? error.message : error);
    return null;
  }
}

/** Stores a thumbs up (1) or down (-1) on an earlier analytics row. Returns false if it could not be saved. */
export async function saveFeedback(id: string, value: 1 | -1): Promise<boolean> {
  const client = getPublicClient();
  if (!client) return false;
  try {
    const { data, error } = await withTimeout(client.rpc("ayan_feedback", { p_id: id, p_value: value }), 3000);
    if (error) throw new Error(error.message);
    console.log(JSON.stringify({ evt: "ayan.feedback", value }));
    return data === true;
  } catch (error) {
    console.error("ayan feedback skipped:", error instanceof Error ? error.message : error);
    return false;
  }
}
