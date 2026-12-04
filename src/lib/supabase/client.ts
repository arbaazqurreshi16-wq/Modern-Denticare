import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseEnabled, supabaseKey, supabaseUrl } from "./config";

let client: SupabaseClient | null = null;

/** Browser client. Null when Supabase is not configured. */
export function getBrowserClient() {
  if (!supabaseEnabled || typeof window === "undefined") return null;
  client ??= createBrowserClient(supabaseUrl!, supabaseKey!);
  return client;
}
