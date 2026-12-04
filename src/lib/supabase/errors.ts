/** A friendly message for a failed network call. Never exposes technical details. */
export function friendlyError(fallback: string) {
  if (typeof navigator !== "undefined" && !navigator.onLine) return "You seem to be offline. Please check your connection and try again.";
  return fallback;
}

/** supabase-js reports a dropped connection as a returned error (not a thrown one). Detect it. */
export function isNetworkError(error: { name?: string; message?: string; status?: number } | null | undefined) {
  if (!error) return false;
  return error.name === "AuthRetryableFetchError" || error.status === 0 || /failed to fetch|fetch failed|networkerror|load failed/i.test(error.message ?? "");
}
