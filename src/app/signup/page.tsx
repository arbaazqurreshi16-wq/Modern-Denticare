import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";
import { PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = { title: "Sign up", robots: { index: false } };

export default function SignupPage() {
  return (<><PageHeader title="Create an account" intro="Free and optional. Use it to keep your AYAN chats and track your reviews." /><Section><AuthForm mode="signup" /></Section></>);
}
