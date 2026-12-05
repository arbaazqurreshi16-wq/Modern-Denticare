import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { friendlyError } from "@/lib/supabase/errors";

/** Loads up to 500 rows of a portal table. `rows` is null until the first load succeeds. */
export function useRows<T>(client: SupabaseClient, table: string, orderBy: string) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    const failed = () => setError(friendlyError("Could not load. Please try again."));
    void client.from(table).select("*").order(orderBy, { ascending: false }).limit(500).then(({ data, error: failure }) => {
      if (failure) return failed();
      setError("");
      setRows(data as T[]);
    }, failed);
  }, [client, table, orderBy]);

  useEffect(load, [load]);

  /** Runs a change, then reloads. Returns false and sets a message if it did not work. */
  const change = useCallback(async (run: () => PromiseLike<{ error: unknown; data: unknown }>) => {
    try {
      const { error: failure, data } = await run();
      // Row level security makes a forbidden change match no rows rather than fail.
      if (failure || (Array.isArray(data) && data.length === 0)) {
        setError("That change was not saved. Check your access and try again.");
        return false;
      }
    } catch {
      setError(friendlyError("That change was not saved. Please try again."));
      return false;
    }
    load();
    return true;
  }, [load]);

  return { rows, error, load, change };
}
