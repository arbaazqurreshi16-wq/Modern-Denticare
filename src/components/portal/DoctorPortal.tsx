"use client";

import { useState } from "react";
import { useAdmin } from "@/lib/supabase/useAdmin";
import { useDoctor } from "@/lib/supabase/useDoctor";
import { AdminNav } from "../AdminNav";
import { SetupNotice } from "../SetupNotice";
import { ButtonLink, buttonStyles } from "../ui";
import { AccessCard } from "./AccessCard";
import { Contacts } from "./Contacts";
import { Restock } from "./Restock";

const sections = [["contacts", "Contacts & Labs"], ["restock", "Restock Inventory"]] as const;

export function DoctorPortal() {
  const { user, client, approved, recheck } = useDoctor();
  const { admin } = useAdmin();
  const [section, setSection] = useState<(typeof sections)[number][0]>("contacts");

  if (!client) return <SetupNotice />;
  if (user === undefined) return <p role="status">Loading…</p>;
  if (!user) return <div className="space-y-4"><p className="text-lg">Log in to continue. New here? Sign up first, then request access.</p><div className="flex flex-wrap gap-3"><ButtonLink href="/login">Log in</ButtonLink><ButtonLink href="/signup" variant="secondary">Sign up</ButtonLink></div></div>;
  if (approved === null) return <p role="status">Checking access…</p>;
  if (!approved) return <AccessCard client={client} user={user} onApproved={recheck} />;

  return (
    <div>
      {admin && <AdminNav />}
      <div role="group" aria-label="Workspace section" className="flex flex-wrap gap-2 border-b border-mint-200 pb-4">
        {sections.map(([id, label]) => <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(id)} className={section === id ? buttonStyles.primary : buttonStyles.secondary}>{label}</button>)}
      </div>
      <h2 className="mb-4 mt-6 text-2xl font-bold">{sections.find(([id]) => id === section)![1]}</h2>
      {section === "contacts" ? <Contacts client={client} admin={admin === true} /> : <Restock client={client} admin={admin === true} />}
    </div>
  );
}
