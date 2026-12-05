"use client";

import type { ReactNode } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { useAdmin } from "@/lib/supabase/useAdmin";
import { useDoctor } from "@/lib/supabase/useDoctor";
import { AdminNav } from "../AdminNav";
import { SetupNotice } from "../SetupNotice";
import { ButtonLink } from "../ui";
import { AccessCard } from "./AccessCard";
import { DoctorNav } from "./DoctorNav";

/** Renders its content only for an approved doctor or admin. Shared by every workspace page. */
export function DoctorGate({ children }: { children: (access: { client: SupabaseClient; user: User; admin: boolean }) => ReactNode }) {
  const { user, client, approved, recheck } = useDoctor();
  const { admin } = useAdmin();

  if (!client) return <SetupNotice />;
  if (user === undefined) return <p role="status">Loading…</p>;
  if (!user) return <div className="space-y-4"><p className="text-lg">Log in to continue. New here? Sign up first, then request access.</p><div className="flex flex-wrap gap-3"><ButtonLink href="/login">Log in</ButtonLink><ButtonLink href="/signup" variant="secondary">Sign up</ButtonLink></div></div>;
  if (approved === null) return <p role="status">Checking access…</p>;
  if (!approved) return <AccessCard client={client} user={user} onApproved={recheck} />;

  return <div>{admin && <div className="print:hidden"><AdminNav /></div>}<DoctorNav admin={admin === true} />{children({ client, user, admin: admin === true })}</div>;
}
