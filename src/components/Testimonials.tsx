import { locations, showSampleTestimonials, testimonials } from "@/data/clinic";
import { mapHref } from "@/lib/links";
import { Section, buttonStyles } from "./ui";

export function Testimonials() {
  const items = testimonials.filter((t) => !t.isSample || showSampleTestimonials);
  return (
    <Section title="Patient feedback" intro="Read what people have written on Google, or share your own experience there.">
      {items.length > 0 && (
        <ul className="mb-8 grid gap-5 md:grid-cols-3">
          {items.map((t) => (
            <li key={t.id} className="rounded-2xl border border-mint-200 bg-white p-6">
              {t.isSample && <p className="mb-3 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">Sample, not a real review</p>}
              <figure>
                <blockquote className="text-lg">{t.quote}</blockquote>
                <figcaption className="mt-4 text-sm text-slate-body">{t.attribution}</figcaption>
              </figure>
            </li>
          ))}
        </ul>
      )}
      <a href={mapHref(locations[0])} target="_blank" rel="noopener noreferrer" className={buttonStyles.secondary}>View us on Google Maps</a>
    </Section>
  );
}
