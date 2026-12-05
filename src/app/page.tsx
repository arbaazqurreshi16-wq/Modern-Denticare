import { CalendarCheck, MapPin, MessageCircle, Phone } from "lucide-react";
import { Gallery } from "@/components/Gallery";
import { AyanPromo } from "@/components/AyanPromo";
import { ClaimList } from "@/components/ClaimList";
import { DoctorCard } from "@/components/DoctorCard";
import { DirectionsLink, InstagramPromo, MapsLink } from "@/components/ExternalLinks";
import { FaqList } from "@/components/FaqList";
import { HoursTable } from "@/components/HoursTable";
import { OpenStatus } from "@/components/OpenStatus";
import { ServiceCard } from "@/components/ServiceCard";
import { Testimonials } from "@/components/Testimonials";
import { ButtonLink, ContactButtons, PhotoFrame, Section, container } from "@/components/ui";
import { UrgentNotice } from "@/components/UrgentNotice";
import { categories, clinic, doctors, faqs, hero, locations, photos, services, social, trustHighlights, trustReasons } from "@/data/clinic";
import { displayPhone, instagramHref, telHref, whatsappHref } from "@/lib/links";

export const revalidate = 60;

export default function Home() {
  return (
    <>
      <section className="bg-mint-100 py-10 sm:py-16">
        <div className={container}>
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <OpenStatus hours={locations[0].hours} />
              <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">{hero.headline}</h1>
              <p className="mt-5 max-w-xl text-lg text-slate-body">{hero.subheadline}</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <ButtonLink href="/book"><CalendarCheck aria-hidden className="size-5" /> Book Appointment</ButtonLink>
                <ButtonLink href="#treatments" variant="secondary">See treatments</ButtonLink>
                <DirectionsLink location={locations[0]} />
              </div>
              <p className="mt-4 text-slate-body">
                Or call <a href={telHref} className="inline-block py-2 font-semibold text-leaf underline">{displayPhone}</a>
              </p>
            </div>
            <PhotoFrame photo={photos.profile} priority sizes="(min-width: 1024px) 50vw, 100vw" />
          </div>
          <h2 className="sr-only">Our commitments</h2>
          <ClaimList items={trustHighlights} className="mt-10 md:grid-cols-3" />
        </div>
      </section>

      <AyanPromo />

      <div id="treatments" className="scroll-mt-20">
        <Section title="Treatments and services" intro="Choose a treatment to see the steps, number of visits and aftercare.">
          <div className="space-y-12">
            {categories.map((category) => {
              const items = services.filter((s) => s.category === category.id);
              if (!items.length) return null;
              return (
                <div key={category.id}>
                  <h3 className="text-xl font-bold">{category.name}</h3>
                  <p className="mt-1 text-slate-body">{category.description}</p>
                  <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((s) => <li key={s.slug}><ServiceCard service={s} heading="h4" /></li>)}
                  </ul>
                </div>
              );
            })}
          </div>
        </Section>
      </div>

      <Gallery />

      <Section title="Why patients trust us" intro={`What ${clinic.name} aims to offer at every visit, including your first.`}>
        <div className="grid items-start gap-8 lg:grid-cols-2">
          <ClaimList items={trustReasons} className="" />
          <PhotoFrame photo={photos.trust} sizes="(min-width: 1024px) 50vw, 100vw" />
        </div>
      </Section>

      <Section title="Meet your dentist">
        <ul className={`grid gap-6 ${doctors.length > 1 ? "lg:grid-cols-2" : ""}`}>
          {doctors.map((d) => <li key={d.id}><DoctorCard doctor={d} heading="h3" /></li>)}
        </ul>
        <p className="mt-8"><ButtonLink href="/about" variant="secondary">About our dentist</ButtonLink></p>
      </Section>

      <Testimonials />

      <Section tinted title="Common questions">
        <FaqList items={faqs} />
        <p className="mt-8"><ButtonLink href="/faqs" variant="secondary">Questions page</ButtonLink></p>
      </Section>

      <Section title="Hours and location">
        <div className="grid gap-8 lg:grid-cols-2">
          {locations.map((l) => (
            <article key={l.id} className="rounded-2xl border border-mint-200 p-6">
              <h3 className="text-xl font-semibold">{l.name}</h3>
              <address className="mt-3 flex gap-3 not-italic text-slate-body">
                <MapPin aria-hidden className="mt-1 size-5 shrink-0 text-leaf" />
                <span>{l.addressLines.join(", ")}, {l.city}, District {l.district}, {l.state} {l.postalCode}</span>
              </address>
              <div className="mt-4"><HoursTable hours={l.hours} /></div>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap"><DirectionsLink location={l} variant="primary" /><MapsLink location={l} /></div>
            </article>
          ))}
          <div className="flex flex-col justify-center gap-5 rounded-2xl bg-mint-100 p-6">
            <h3 className="text-xl font-semibold">Plan your visit</h3>
            <p className="flex gap-3"><Phone aria-hidden className="size-5 shrink-0 text-leaf" />Call before travelling, especially around holidays.</p>
            <p className="flex gap-3"><MessageCircle aria-hidden className="size-5 shrink-0 text-leaf" />
              <span>Prefer to type? <a href={whatsappHref()} target="_blank" rel="noopener noreferrer" className="font-semibold text-leaf underline">Message us on WhatsApp</a>.</span>
            </p>
            <ContactButtons />
          </div>
        </div>
      </Section>

      {instagramHref(social.instagram) && <Section><InstagramPromo /></Section>}

      <Section><UrgentNotice /></Section>
    </>
  );
}
