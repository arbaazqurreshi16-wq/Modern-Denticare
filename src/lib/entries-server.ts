import "server-only";
import { getPublicClient } from "./supabase/server";
import type { Entry } from "./entries";

/** Approved reviews and comments only. Returns [] when Supabase is off or fails. */
export async function fetchApproved(limit = 50): Promise<Entry[]> {
  const client = getPublicClient();
  if (!client) return [];
  try {
    const { data, error } = await client
      .from("entries")
      .select("id,kind,rating,display_name,body,status,created_at")
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return data as Entry[];
  } catch (error) {
    console.error("fetchApproved:", error instanceof Error ? error.message : error);
    return [];
  }
}
