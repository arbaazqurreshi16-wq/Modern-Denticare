import { useCallback, useEffect, useState } from "react";
import { getBrowserClient } from "./client";
import { useUser } from "./session";

/**
 * The portal access check, matching useAdmin. `approved` is null while checking, and true for admins.
 * It only decides what to show: row level security in supabase/schema.sql protects the data.
 */
export function useDoctor() {
  const user = useUser();
  const client = getBrowserClient();
  const uid = user?.id;
  const [attempt, setAttempt] = useState(0);
  const [check, setCheck] = useState<{ uid: string; approved: boolean } | null>(null);

  useEffect(() => {
    if (!client || !uid) return;
    void client.rpc("is_approved_doctor").then(({ data }) => setCheck({ uid, approved: data === true }), () => setCheck({ uid, approved: false }));
  }, [client, uid, attempt]);

  const recheck = useCallback(() => setAttempt((n) => n + 1), []);
  return { user, client, approved: check && check.uid === uid ? check.approved : null, recheck };
}
