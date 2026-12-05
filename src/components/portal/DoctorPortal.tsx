"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ButtonLink, buttonStyles } from "../ui";
import { Contacts } from "./Contacts";
import { DoctorGate } from "./DoctorGate";
import { Restock } from "./Restock";

const sections = [["contacts", "Contacts & Labs"], ["restock", "Restock Inventory"]] as const;

function Workspace({ client, admin }: { client: SupabaseClient; admin: boolean }) {
  const [section, setSection] = useState<(typeof sections)[number][0]>("contacts");
  return (
    <>
      <div className="flex flex-wrap gap-2 border-b border-mint-200 pb-4">
        <div role="group" aria-label="Workspace section" className="flex flex-wrap gap-2">
          {sections.map(([id, label]) => <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(id)} className={section === id ? buttonStyles.primary : buttonStyles.secondary}>{label}</button>)}
        </div>
        <ButtonLink href="/doctor/cases" variant="secondary">Case discussions</ButtonLink>
      </div>
      <h2 className="mb-4 mt-6 text-2xl font-bold">{sections.find(([id]) => id === section)![1]}</h2>
      {section === "contacts" ? <Contacts client={client} admin={admin} /> : <Restock client={client} admin={admin} />}
    </>
  );
}

export function DoctorPortal() {
  return <DoctorGate>{({ client, admin }) => <Workspace client={client} admin={admin} />}</DoctorGate>;
}
