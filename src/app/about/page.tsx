import type { Metadata } from "next";
import { DoctorCard } from "@/components/DoctorCard";
import { ContactButtons, PageHeader, PhotoFrame, Section } from "@/components/ui";
import { clinic, doctors, locations, photos } from "@/data/clinic";

export const metadata: Metadata = { title: "Our dentist", description: `Meet the dentist at ${clinic.name}, ${locations[0].city}.` };

export default function AboutPage() {
  return (
    <>
      <PageHeader title="Our dentist" intro={`The person looking after your teeth at ${clinic.name}.`} />
      <Section>
        <ul className="space-y-8">
          {doctors.map((d) => <li key={d.id}><DoctorCard doctor={d} /></li>)}
        </ul>
      </Section>
      <Section tinted title="Feeling nervous?" intro="Many people do. Tell us before we start, ask for each step to be explained, and agree on a signal to pause.">
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <ContactButtons />
          <PhotoFrame photo={photos.about} sizes="(min-width: 1024px) 50vw, 100vw" />
        </div>
      </Section>
    </>
  );
}
