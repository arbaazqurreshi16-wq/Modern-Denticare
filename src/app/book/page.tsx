import type { Metadata } from "next";
import { BookingForm } from "@/components/BookingForm";
import { HoursTable } from "@/components/HoursTable";
import { ContactButtons, PageHeader, PhotoFrame, Section } from "@/components/ui";
import { locations, photos, services } from "@/data/clinic";

export const metadata: Metadata = { title: "Request an appointment", description: "Send an appointment request on WhatsApp." };

export default async function BookPage({ searchParams }: PageProps<"/book">) {
  const { service } = await searchParams;
  const selected = services.find((s) => s.slug === service)?.slug ?? "";
  return (
    <>
      <PageHeader title="Request an appointment" intro="Tell us your preferred date and time. Review the details, then send them on WhatsApp or call us." />
      <Section>
        <div className="grid gap-12 lg:grid-cols-[3fr_2fr]">
          <BookingForm key={selected} initialService={selected} />
          <div className="space-y-6">
            <PhotoFrame photo={photos.booking} sizes="(min-width: 1024px) 40vw, 100vw" />
            <h2 className="text-xl font-bold">Timings</h2>
            <HoursTable hours={locations[0].hours} />
            <p className="text-slate-body">In pain or in a hurry? Please call.</p>
            <ContactButtons />
          </div>
        </div>
      </Section>
    </>
  );
}
