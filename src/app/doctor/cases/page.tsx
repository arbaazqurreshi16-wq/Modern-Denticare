import type { Metadata } from "next";
import { CaseList } from "@/components/cases/CaseList";
import { PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = { title: "Case discussions", robots: { index: false } };

export default function CasesPage() {
  return (<><PageHeader title="Case discussions" intro="Anonymised cases and photos, for approved doctors." /><Section><CaseList /></Section></>);
}
