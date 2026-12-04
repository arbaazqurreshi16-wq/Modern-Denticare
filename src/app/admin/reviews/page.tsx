import type { Metadata } from "next";
import { AdminModeration } from "@/components/AdminModeration";
import { PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = { title: "Approve reviews", robots: { index: false } };

export default function AdminReviewsPage() {
  return (<><PageHeader title="Approve reviews" intro="Reviews and comments appear on the website only after you approve them." /><Section><AdminModeration /></Section></>);
}
