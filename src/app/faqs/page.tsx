import type { Metadata } from "next";
import { FaqList } from "@/components/FaqList";
import { ContactButtons, PageHeader, Section } from "@/components/ui";
import { faqs } from "@/data/clinic";

export const metadata: Metadata = { title: "Questions and answers", description: "Answers to common questions about visiting the clinic." };

export default function FaqPage() {
  return (
    <>
      <PageHeader title="Questions and answers" intro="Short answers to what patients often ask." />
      <Section><FaqList items={faqs} /></Section>
      <Section tinted title="Still unsure?"><ContactButtons /></Section>
    </>
  );
}
