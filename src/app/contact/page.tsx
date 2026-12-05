import type { Metadata } from "next";
import { MapPin } from "lucide-react";
import { DirectionsLink, InstagramLink, MapsLink } from "@/components/ExternalLinks";
import { HoursTable } from "@/components/HoursTable";
import { OpenStatus } from "@/components/OpenStatus";
import { ContactButtons, PageHeader, PhotoFrame, Section } from "@/components/ui";
import { UrgentNotice } from "@/components/UrgentNotice";
import { locations, photos } from "@/data/clinic";
import { mapEmbedSrc } from "@/lib/links";

export const metadata: Metadata = { title: "Contact and timings", description: "Address, opening hours, phone and WhatsApp." };

export default function ContactPage() {
  return (
    <>
      <PageHeader title="Contact and timings" intro="Call or message us before you travel, especially around holidays." />
      <Section>
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <div className="space-y-4">
            <ContactButtons />
            <InstagramLink />
          </div>
          <PhotoFrame photo={photos.contact} sizes="(min-width: 1024px) 50vw, 100vw" />
        </div>
      </Section>
      {locations.map((l) => (
        <Section key={l.id} tinted title={l.name}>
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="space-y-6">
              <OpenStatus hours={l.hours} />
              <address className="flex gap-3 text-lg not-italic">
                <MapPin aria-hidden className="mt-1 size-5 shrink-0 text-leaf" />
                <span>{l.addressLines.join(", ")}, {l.city}, District {l.district}, {l.state} {l.postalCode}</span>
              </address>
              <div className="rounded-2xl border border-mint-200 bg-white px-5 py-3"><HoursTable hours={l.hours} /></div>
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap"><DirectionsLink location={l} variant="primary" /><MapsLink location={l} /></div>
            </div>
            <iframe title={`Map showing ${l.name}`} src={mapEmbedSrc(l)} loading="lazy" referrerPolicy="no-referrer-when-downgrade"
              className="h-96 w-full rounded-2xl border border-mint-200 bg-mint-100 lg:h-full" />
          </div>
        </Section>
      ))}
      <Section><UrgentNotice /></Section>
    </>
  );
}
