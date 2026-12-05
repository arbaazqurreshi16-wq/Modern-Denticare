import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PatientChart } from "@/components/patients/PatientChart";
import { PageHeader, Section } from "@/components/ui";
import { isUuid } from "@/lib/portal/cases";

// The title never carries the patient's name: it would end up in browser history.
export const metadata: Metadata = { title: "Patient chart", robots: { index: false }, referrer: "no-referrer" };

export default async function PatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  return (<><PageHeader title="Patient chart" intro="Confidential. For approved doctors only." /><Section><PatientChart id={id} /></Section></>);
}
