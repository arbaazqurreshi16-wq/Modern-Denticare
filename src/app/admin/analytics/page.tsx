import type { Metadata } from "next";
import { AdminAnalytics } from "@/components/AdminAnalytics";
import { PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = { title: "Chat analytics", robots: { index: false } };

export default function AdminAnalyticsPage() {
  return (<><PageHeader title="Chat analytics" intro="How AYAN is answering visitors. No message text or visitor identity is stored in these figures." /><Section><AdminAnalytics /></Section></>);
}
