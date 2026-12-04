import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";
import { PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = { title: "Log in", robots: { index: false } };

export default function LoginPage() {
  return (<><PageHeader title="Log in" intro="Log in to write reviews and let AYAN remember your chats." /><Section><AuthForm mode="login" /></Section></>);
}
