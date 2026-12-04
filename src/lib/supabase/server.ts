import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { supabaseEnabled, supabaseKey, supabaseUrl } from "./config";

/** Client acting as the signed-in visitor (reads the session cookie). */
export async function getServerClient() {
  if (!supabaseEnabled) return null;
  const store = await cookies();
  return createServerClient(supabaseUrl!, supabaseKey!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* read-only here */ }
      },
    },
  });
}

/** Client with no session, for public data only. */
export function getPublicClient() {
  if (!supabaseEnabled) return null;
  return createClient(supabaseUrl!, supabaseKey!, {
    auth: { persistSession: false, autoRefreshToken: false },
    // Never let a slow or unreachable database hold up a page or a chat reply.
    global: { fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(5000) }) },
  });
}
