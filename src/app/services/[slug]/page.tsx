import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarCheck, Check, Clock, PhoneCall } from "lucide-react";
import type { ReactNode } from "react";
import { FaqList } from "@/components/FaqList";
import { ServiceCard } from "@/components/ServiceCard";
import { ButtonLink, ContactButtons, PageHeader, PhotoFrame, Section, container } from "@/components/ui";
import { services, urgentAdvice } from "@/data/clinic";
import { displayPhone, telHref } from "@/lib/links";

export const dynamicParams = false;

export const generateStaticParams = () => services.map(({ slug }) => ({ slug }));

const findService = (slug: string) => services.find((s) => s.slug === slug);

export async function generateMetadata({ params }: PageProps<"/services/[slug]">): Promise<Metadata> {
  const service = findService((await params).slug);
  return service ? { title: service.name, description: service.summary } : {};
}

const parts = [
  ["overview", "Overview"], ["who", "Who it helps"], ["before", "Before"],
  ["during", "During"], ["after", "After"], ["questions", "Questions"],
];

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
      <h2 id={`${id}-title`} className="mb-5 text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex gap-3"><Check aria-hidden className="mt-1 size-5 shrink-0 text-leaf" />{item}</li>
      ))}
    </ul>
  );
}

export default async function ServicePage({ params }: PageProps<"/services/[slug]">) {
  const service = findService((await params).slug);
  if (!service) notFound();
  // Same category first, then the rest.
  const related = services
    .filter((s) => s.slug !== service.slug)
    .sort((a, b) => Number(b.category === service.category) - Number(a.category === service.category))
    .slice(0, 3);
  const bookHref = { pathname: "/book", query: { service: service.slug } };

  return (
    <>
      <PageHeader title={service.name} intro={service.summary} />
      <div className={`${container} pt-6`}>
        <Link href="/services" className="inline-flex min-h-11 items-center gap-2 font-semibold text-leaf">
          <ArrowLeft aria-hidden className="size-4" /> All treatments
        </Link>
      </div>
      <div className={`${container} pt-6`}>
        <nav aria-label="On this page">
          <ul className="flex flex-wrap gap-2">
            {parts.map(([id, label]) => (
              <li key={id}><a href={`#${id}`} className="inline-flex min-h-11 items-center rounded-full border border-mint-200 px-4 font-medium hover:bg-mint-100">{label}</a></li>
            ))}
          </ul>
        </nav>
      </div>
      <div className={`${container} grid gap-12 py-12 lg:grid-cols-[3fr_2fr]`}>
        <div className="space-y-12">
          <Part id="overview" title="What it involves">
            <p className="text-lg">{service.overview}</p>
            <p className="mt-5 flex gap-3 rounded-2xl bg-mint-100 p-5">
              <Clock aria-hidden className="size-6 shrink-0 text-leaf" />
              <span><strong className="block">Approximate duration</strong>{service.duration}</span>
            </p>
          </Part>
          <Part id="who" title="Who it can help"><List items={service.signs} /><p className="mt-4 text-slate-body">An examination is needed to know whether this treatment is right for you.</p></Part>
          <Part id="before" title="Before your visit"><List items={service.before} /></Part>
          <Part id="during" title="During your care">
            <ol className="space-y-6">
              {service.steps.map((step, i) => (
                <li key={step.title} className="flex gap-4">
                  <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-leaf font-bold text-white">{i + 1}</span>
                  <div>
                    <h3 className="text-lg font-semibold">{step.title}</h3>
                    <p className="mt-1 text-slate-body">{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Part>
          <Part id="after" title="After your visit">
            <List items={service.aftercare} />
            <div className="mt-6 rounded-2xl border-2 border-amber-600 bg-amber-50 p-5">
              <h3 className="flex items-center gap-2 text-xl font-bold"><PhoneCall aria-hidden className="size-5" /> Call us if</h3>
              <ul className="mt-3 list-disc space-y-1 pl-5">{service.callUs.map((c) => <li key={c}>{c}</li>)}</ul>
              <p className="mt-3">Clinic: <a href={telHref} className="font-bold underline">{displayPhone}</a></p>
              <p className="mt-2 font-semibold">{urgentAdvice.emergency}</p>
            </div>
          </Part>
          <Part id="questions" title="Common questions"><FaqList items={service.faqs} /></Part>
        </div>
        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <PhotoFrame photo={service.photo} priority sizes="(min-width: 1024px) 40vw, 100vw" />
          <ButtonLink href={bookHref}><CalendarCheck aria-hidden className="size-5" /> Request this appointment</ButtonLink>
        </aside>
      </div>
      <Section title="Related treatments">
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {related.map((s) => <li key={s.slug}><ServiceCard service={s} /></li>)}
        </ul>
      </Section>
      <Section tinted title="Talk to us about this treatment" intro="This is general information. Steps and timing can differ from person to person.">
        <ContactButtons />
        <p className="mt-3"><ButtonLink href={bookHref} variant="secondary">Request an appointment</ButtonLink></p>
        <h3 className="mt-10 font-semibold">Further reading</h3>
        <ul className="mt-2 space-y-1">
          {service.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-block py-1 text-leaf underline">{s.label}</a></li>)}
        </ul>
      </Section>
    </>
  );
}
