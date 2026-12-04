import Link from "next/link";
import { locations, showSampleTestimonials, testimonials } from "@/data/clinic";
import { fetchApproved } from "@/lib/entries-server";
import { mapHref } from "@/lib/links";
import { ReviewList } from "./ReviewList";
import { Section, buttonStyles } from "./ui";

export async function Testimonials() {
  const approved = (await fetchApproved(4)).slice(0, 4);
  const fixed = testimonials.filter((t) => !t.isSample || showSampleTestimonials);
  return (
    <Section title="Patient feedback" intro="Reviews and comments from patients, shown after the clinic approves them.">
      {approved.length > 0 && <div className="mb-8"><ReviewList entries={approved} /></div>}
      {fixed.length > 0 && (
        <ul className="mb-8 grid gap-5 md:grid-cols-3">
          {fixed.map((t) => <li key={t.id} className="rounded-2xl border border-mint-200 bg-white p-6"><blockquote className="text-lg">{t.quote}</blockquote><p className="mt-4 text-sm text-slate-body">{t.attribution}</p></li>)}
        </ul>
      )}
      <div className="flex flex-wrap gap-3">
        <Link href="/reviews#write" className={buttonStyles.primary}>Write a review</Link>
        <Link href="/reviews" className={buttonStyles.secondary}>Read all reviews</Link>
        <a href={mapHref(locations[0])} target="_blank" rel="noopener noreferrer" className={buttonStyles.secondary}>Google Maps</a>
      </div>
    </Section>
  );
}
