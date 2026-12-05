import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CaseDetail } from "@/components/cases/CaseDetail";
import { PageHeader, Section } from "@/components/ui";
import { isUuid } from "@/lib/portal/cases";

export const metadata: Metadata = { title: "Case discussion", robots: { index: false }, referrer: "no-referrer" };

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  return (<><PageHeader title="Case discussion" intro="For approved doctors only." /><Section><CaseDetail id={id} /></Section></>);
}
