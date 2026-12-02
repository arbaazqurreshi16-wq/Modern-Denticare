import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/ui";
import { services, urgentAdvice } from "@/data/clinic";

export const metadata: Metadata = { title: "Health references" };

const sources = [...new Map([...services.flatMap((s) => s.sources), urgentAdvice.source].map((s) => [s.url, s])).values()];
const link = "inline-block py-1 text-leaf underline";

export default function CreditsPage() {
  return (
    <>
      <PageHeader title="Health references" intro="Treatment information is summarised in our own words from the references below. Clinic photos are the clinic\u2019s own; treatment pictures are illustrations made for this website." />
      <Section title="Health references">
        <ul>{sources.map((s) => <li key={s.url}><a href={s.url} className={link} target="_blank" rel="noopener noreferrer">{s.label}</a></li>)}</ul>
      </Section>
    </>
  );
}
