import type { Metadata } from "next";
import { Finance } from "@/components/billing/Finance";
import { PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = { title: "Finance", robots: { index: false }, referrer: "no-referrer" };

export default function FinancePage() {
  return (<><PageHeader title="Monthly income and expenses" intro="For the clinic admin only." /><Section><Finance /></Section></>);
}
