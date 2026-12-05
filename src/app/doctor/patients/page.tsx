import type { Metadata } from "next";
import { PatientDirectory } from "@/components/patients/PatientDirectory";
import { PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = { title: "Patient records", robots: { index: false }, referrer: "no-referrer" };

export default function PatientsPage() {
  return (<><PageHeader title="Patient records" intro="Confidential. For approved doctors only." /><Section><PatientDirectory /></Section></>);
}
