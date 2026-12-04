/** Keyword replies used when no API key is set, or the AI service is unavailable. English only. */
import { services } from "@/data/clinic";
import { runTool } from "./tools";
import type { BookingDraft, ChatLink } from "./types";

const keywords: [string, RegExp][] = [
  ["root-canal-treatment", /root\s*canal|\brct\b/i],
  ["tooth-fillings", /filling|cavity|cavities|decay|hole/i],
  ["tooth-extraction", /extract|remov|pull|wisdom/i],
  ["gum-treatment", /gum|scaling|deep clean|root planing/i],
  ["crowns-and-bridges", /crown|bridge|\bcap\b/i],
  ["dentures", /denture|false teeth/i],
  ["dental-implants", /implant/i],
  ["teeth-whitening", /whiten|yellow|stain/i],
  ["check-up-and-cleaning", /check[\s-]?up|clean/i],
];

export function basicReply(text: string): { reply: string; links: ChatLink[]; topic?: string; booking?: BookingDraft } {
  const service = services.find((s) => s.slug === keywords.find(([, p]) => p.test(text))?.[0]);

  if (/book|appointment|visit|schedule/i.test(text)) {
    const { links, booking } = runTool("prepare_booking", service ? { slug: service.slug } : {});
    return { reply: "Happy to help! Use the options below to request a time. Your time is booked only when the clinic confirms.", links, booking, topic: "booking" };
  }
  if (/open|close|timing|hour|sunday|address|where|location|direction|phone|number|contact|doctor|dentist/i.test(text)) {
    const { data, links } = runTool("get_clinic_info");
    const info = data as { status: string; address: string; phone: string; hours: string[]; dentists: { name: string; qualifications: string }[] };
    return { reply: `${info.status}.\n\n${info.hours.join("\n")}\n\n${info.address}\nPhone: ${info.phone}\nDentist: ${info.dentists.map((d) => `${d.name}, ${d.qualifications}`).join("; ")}`, links, topic: "clinic-info" };
  }
  if (/cost|price|fee|charge/i.test(text)) {
    return { reply: "The cost depends on what you need. Ask for an estimate after your examination, before treatment begins.", links: runTool("prepare_booking").links, topic: "pricing" };
  }
  if (/tip|brush|floss/i.test(text)) return { reply: `Tooth tip: ${(runTool("get_tooth_tip").data as { tip: string }).tip}`, links: [], topic: "tips" };
  if (service) {
    return { reply: `${service.name}: ${service.overview}\n\nDuration: ${service.duration}\n\nA dentist needs to examine you to say whether it is right for you.`, links: [...runTool("get_treatment", { slug: service.slug }).links, ...runTool("prepare_booking", { slug: service.slug }).links.slice(0, 1)], topic: service.slug };
  }
  if (/treatment|service|offer|help with/i.test(text)) return { reply: `We have information on: ${services.map((s) => s.name).join(", ")}. Which one interests you?`, links: runTool("list_treatments").links, topic: "treatments" };
  if (/^\s*(hi|hello|hey|namaste|salaam|thanks|thank you)\b/i.test(text)) return { reply: "Hello! 😊 Ask me about treatments, timings or booking, or try the tooth quiz.", links: [], topic: "greeting" };
  return { reply: "I’m not sure about that one. Try asking about a treatment, timings, booking or a brushing tip. For advice about your own teeth, please call the clinic.", links: runTool("get_clinic_info").links.slice(1) };
}
