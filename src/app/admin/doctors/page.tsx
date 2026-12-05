import type { Metadata } from "next";
import { AdminDoctors } from "@/components/AdminDoctors";
import { PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = { title: "Manage doctors", robots: { index: false } };

export default function AdminDoctorsPage() {
  return (<><PageHeader title="Manage doctors" intro="Approve, invite or remove access to the doctor workspace." /><Section><AdminDoctors /></Section></>);
}
