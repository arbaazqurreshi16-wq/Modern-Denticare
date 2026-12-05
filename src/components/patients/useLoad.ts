import { useCallback, useEffect, useRef, useState } from "react";
import { friendlyError } from "@/lib/supabase/errors";

/**
 * Runs a database read and keeps the latest answer. `fetcher` must be stable (useCallback) and throw on
 * failure. `data` is undefined until the first read succeeds.
 */
export function useLoad<T>(fetcher: () => Promise<T>) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState("");
  const latest = useRef(0);

  const load = useCallback(() => {
    const turn = ++latest.current;
    void fetcher().then(
      (next) => { if (turn === latest.current) { setError(""); setData(next); } },
      () => { if (turn === latest.current) setError(friendlyError("Could not load. Please try again.")); },
    );
  }, [fetcher]);

  useEffect(load, [load]);
  return { data, error, setError, load };
}

/** Unwraps a Supabase answer, throwing on error. */
export async function rows<T>(query: PromiseLike<{ data: unknown; error: unknown }>) {
  const { data, error } = await query;
  if (error) throw new Error("query failed");
  return data as T;
}
