/** The facts AYAN may use. Everything comes from src/data/clinic.ts. */
import { assistant, clinic, doctors, faqs, locations, services, urgentAdvice } from "@/data/clinic";
import { days, formatTime, openStatus } from "@/lib/hours";
import { displayPhone, mapHref, telHref, whatsappHref } from "@/lib/links";
import { searchKnowledge } from "./knowledge";
import type { ChatLink } from "./types";

/** `topics` names the clinic content a tool used (for analytics). */
export interface ToolOutput { data: unknown; links: ChatLink[]; topics?: string[] }

const findService = (slug: unknown) => services.find((s) => s.slug === slug);
const slugSchema = { type: "string" as const, enum: services.map((s) => s.slug) };
const noInput = { type: "object" as const, properties: {}, additionalProperties: false };

export const toolDefinitions = [
  { name: "list_treatments", description: "List the treatments the clinic website describes.", input_schema: noInput },
  { name: "get_treatment", description: "Get details of one treatment: what happens, duration, care before and after, warning signs and common questions.", input_schema: { type: "object" as const, properties: { slug: slugSchema }, required: ["slug"], additionalProperties: false } },
  { name: "get_clinic_info", description: "Get opening hours, whether the clinic is open right now, address, phone, dentist and general FAQs.", input_schema: noInput },
  { name: "prepare_booking", description: "Give the visitor a link to the appointment request form, optionally with a treatment preselected. This does not book anything.", input_schema: { type: "object" as const, properties: { slug: slugSchema }, additionalProperties: false } },
  { name: "search_clinic_knowledge", description: "Search the clinic's own content (treatments, aftercare, preparation, warning signs, FAQs, hours, dentist) for passages that answer a question. Use an English query. Prefer this for any specific question.", input_schema: { type: "object" as const, properties: { query: { type: "string" as const, maxLength: 200 } }, required: ["query"], additionalProperties: false } },
  { name: "get_tooth_tip", description: "Get a daily tooth care tip.", input_schema: noInput },
];

export function runTool(name: string, input: Record<string, unknown> = {}): ToolOutput {
  const location = locations[0];
  switch (name) {
    case "list_treatments":
      return { data: services.map(({ slug, name: title, summary }) => ({ slug, name: title, summary })), links: [{ label: "All treatments", href: "/services" }], topics: ["treatments"] };
    case "get_treatment": {
      const s = findService(input.slug);
      if (!s) return { data: { error: "Unknown treatment" }, links: [] };
      const { name: title, summary, overview, signs, before, steps, duration, aftercare, callUs, faqs: questions } = s;
      return { data: { name: title, summary, overview, signs, before, steps, duration, aftercare, callUs, faqs: questions }, links: [{ label: `Read about ${title.toLowerCase()}`, href: `/services/${s.slug}` }], topics: [s.slug] };
    }
    case "get_clinic_info":
      return {
        data: {
          clinic: clinic.name,
          status: openStatus(location.hours).label,
          hours: days.map((d) => { const h = location.hours[d]; return `${d}: ${h ? `${formatTime(h.open)} to ${formatTime(h.close)}` : "closed"}`; }),
          address: [...location.addressLines, location.city, location.district, location.postalCode].join(", "),
          phone: displayPhone,
          dentists: doctors.map(({ name: n, qualifications, languages }) => ({ name: n, qualifications, languages })),
          faqs,
        },
        links: [{ label: "Directions", href: mapHref(location) }, { label: "Call the clinic", href: telHref }],
        topics: ["clinic-info"],
      };
    case "prepare_booking": {
      const s = findService(input.slug);
      return {
        data: { note: "A link to the request form is shown to the visitor. Nothing is booked until the clinic confirms." },
        links: [{ label: "Request an appointment", href: s ? `/book?service=${s.slug}` : "/book" }, { label: "WhatsApp the clinic", href: whatsappHref() }],
        topics: ["booking"],
      };
    }
    case "search_clinic_knowledge": {
      const found = searchKnowledge(String(input.query ?? "").slice(0, 200));
      return {
        data: found.length ? found.map(({ title, text }) => ({ title, text })) : { note: "Nothing relevant found. Do not guess; suggest calling the clinic." },
        links: found.flatMap((c) => (c.href ? [{ label: c.title.split(":")[0], href: c.href }] : [])).slice(0, 2),
        topics: [...new Set(found.map((c) => c.id.split(":")[0]))],
      };
    }
    case "get_tooth_tip":
      return { data: { tip: assistant.tips[Math.floor(Math.random() * assistant.tips.length)] }, links: [], topics: ["tips"] };
    default:
      return { data: { error: "Unknown tool" }, links: [] };
  }
}

const urgentPattern = /knock(ed)?[\s-]*out|bleed\w*.*(stop|heavy|lot)|(heavy|non[\s-]?stop|uncontrolled).*bleed|(can'?t|cannot|trouble|difficult\w*|hard to)\s*(to\s+)?(breath|swallow)|swell\w*.*(face|eye|neck|throat|spread)|(face|neck|throat|eye).*swell|broken jaw|accident|severe (pain|tooth)|unbearable|fever/i;

/** Checked before any AI call, so urgent advice never depends on a model. */
export const isUrgent = (text: string) => urgentPattern.test(text);

export const urgentReply = {
  reply: `This may need urgent care.\n\n${urgentAdvice.emergency}\n\nKnocked-out or broken tooth: ${urgentAdvice.text}\n\nPlease call the clinic on ${displayPhone} now. If it is closed or you cannot get through, go to a hospital.`,
  links: [{ label: "Call the clinic", href: telHref }, { label: "Call 108", href: "tel:108" }],
};
