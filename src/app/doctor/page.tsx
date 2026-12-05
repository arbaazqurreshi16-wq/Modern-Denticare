import type { Metadata } from "next";
import { DoctorPortal } from "@/components/portal/DoctorPortal";
import { PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = { title: "Doctor workspace", robots: { index: false } };

export default function DoctorPage() {
  return (<><PageHeader title="Doctor workspace" intro="Clinic contacts, labs and restocking, for approved doctors." /><Section><DoctorPortal /></Section></>);
}
