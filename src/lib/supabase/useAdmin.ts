import { useEffect, useState } from "react";
import { getBrowserClient } from "./client";
import { useUser } from "./session";

/**
 * The admin check shared by clinic-only pages. `admin` is null while checking.
 * It only decides what to show: row level security in supabase/schema.sql protects the data.
 */
export function useAdmin() {
  const user = useUser();
  const client = getBrowserClient();
  const uid = user?.id;
  const [check, setCheck] = useState<{ uid: string; admin: boolean } | null>(null);

  useEffect(() => {
    if (!client || !uid) return;
    void client.rpc("is_admin").then(({ data }) => setCheck({ uid, admin: data === true }), () => setCheck({ uid, admin: false }));
  }, [client, uid]);

  // A result for a previous account is never reused.
  return { user, client, admin: check && check.uid === uid ? check.admin : null };
}
