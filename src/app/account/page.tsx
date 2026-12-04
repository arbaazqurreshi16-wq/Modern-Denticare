import type { Metadata } from "next";
import { AccountPanel } from "@/components/AccountPanel";
import { PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

export default function AccountPage() {
  return (<><PageHeader title="Your account" intro="Your details, reviews and saved chats." /><Section><AccountPanel /></Section></>);
}
