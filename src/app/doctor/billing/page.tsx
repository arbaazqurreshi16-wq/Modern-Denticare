import type { Metadata } from "next";
import { InvoiceList } from "@/components/billing/InvoiceList";
import { PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = { title: "Billing", robots: { index: false }, referrer: "no-referrer" };

export default function BillingPage() {
  return (<><PageHeader title="Billing and invoices" intro="For approved doctors only." /><Section><InvoiceList /></Section></>);
}
