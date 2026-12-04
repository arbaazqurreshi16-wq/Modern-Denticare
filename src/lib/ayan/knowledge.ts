/** Small retrieval index over the clinic's own content (the "R" in RAG). No external service needed. */
import { assistant, clinic, doctors, faqs, locations, services } from "@/data/clinic";
import { days, formatTime } from "@/lib/hours";
import { displayPhone } from "@/lib/links";

export interface Chunk { id: string; title: string; text: string; href?: string }

const stop = new Set("a an the and or of to in on at is are was be do does did i you my me we it its this that for with from about what how when can will should would could any not no yes please tell".split(" "));
const stem = (w: string) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w);
const tokens = (text: string) => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 1 && !stop.has(w)).map(stem);

function build(): Chunk[] {
  const out: Chunk[] = [];
  for (const s of services) {
    const href = `/services/${s.slug}`;
    out.push(
      { id: `${s.slug}:what`, title: s.name, href, text: `${s.summary} ${s.overview} Helps with: ${s.signs.join("; ")}. Duration: ${s.duration}.` },
      { id: `${s.slug}:steps`, title: `${s.name}: what happens`, href, text: s.steps.map((x) => `${x.title}: ${x.detail}`).join(" ") },
      { id: `${s.slug}:prep`, title: `${s.name}: before your visit`, href, text: s.before.join(" ") },
      { id: `${s.slug}:after`, title: `${s.name}: aftercare and warning signs`, href, text: `Aftercare: ${s.aftercare.join(" ")} Call the clinic if: ${s.callUs.join("; ")}.` },
      ...s.faqs.map((f, i) => ({ id: `${s.slug}:faq${i}`, title: `${s.name}: ${f.question}`, href, text: f.answer })),
    );
  }
  faqs.forEach((f, i) => out.push({ id: `faq${i}`, title: f.question, href: "/faqs", text: f.answer }));
  const l = locations[0];
  out.push(
    { id: "hours", title: "Clinic hours and address", href: "/contact", text: `${clinic.name}: ${days.map((d) => `${d} ${l.hours[d] ? `${formatTime(l.hours[d]!.open)} to ${formatTime(l.hours[d]!.close)}` : "closed"}`).join(", ")}. Address: ${[...l.addressLines, l.city, l.district, l.postalCode].join(", ")}. Phone: ${displayPhone}.` },
    { id: "dentist", title: "Our dentist", href: "/about", text: doctors.map((d) => `${d.name}, ${d.qualifications}. Languages: ${d.languages.join(", ")}.`).join(" ") },
    { id: "tips", title: "Daily tooth care tips", text: assistant.tips.join(" ") },
  );
  return out;
}

let index: { chunk: Chunk; tf: Map<string, number>; titleTokens: Set<string> }[] | null = null;
let df = new Map<string, number>();

function ensure() {
  if (index) return index;
  index = build().map((chunk) => {
    const tf = new Map<string, number>();
    tokens(chunk.text).forEach((t) => tf.set(t, (tf.get(t) ?? 0) + 1));
    return { chunk, tf, titleTokens: new Set(tokens(chunk.title)) };
  });
  df = new Map();
  index.forEach(({ tf, titleTokens }) => new Set([...tf.keys(), ...titleTokens]).forEach((t) => df.set(t, (df.get(t) ?? 0) + 1)));
  return index;
}

export function searchKnowledge(query: string, limit = 4): Chunk[] {
  const idx = ensure();
  const q = [...new Set(tokens(query))];
  if (!q.length) return [];
  return idx
    .map(({ chunk, tf, titleTokens }) => {
      const score = q.reduce((sum, t) => {
        const idf = Math.log(1 + idx.length / (df.get(t) ?? idx.length));
        return sum + idf * (Math.min(tf.get(t) ?? 0, 3) + (titleTokens.has(t) ? 2 : 0));
      }, 0);
      return { chunk, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => r.chunk);
}
