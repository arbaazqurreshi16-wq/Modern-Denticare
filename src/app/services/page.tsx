import type { Metadata } from "next";
import { ServiceExplorer } from "@/components/ServiceExplorer";
import { PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = { title: "Dental treatments", description: "Dental treatments explained step by step, in plain language." };

export default function ServicesPage() {
  return (
    <>
      <PageHeader title="Dental treatments" intro="Choose a treatment to see what happens, step by step. Your dentist will advise what suits you after an examination." />
      <Section><ServiceExplorer /></Section>
    </>
  );
}
