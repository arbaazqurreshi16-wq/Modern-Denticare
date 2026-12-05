import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { InvoiceView } from "@/components/billing/InvoiceView";
import { PageHeader, Section } from "@/components/ui";
import { isUuid } from "@/lib/portal/cases";

export const metadata: Metadata = { title: "Invoice", robots: { index: false }, referrer: "no-referrer" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  return (<><PageHeader title="Invoice" intro="For approved doctors only." /><Section><Suspense><InvoiceView id={id} /></Suspense></Section></>);
}
