import { ChevronDown } from "lucide-react";
import type { Faq } from "@/data/clinic";

export function FaqList({ items }: { items: Faq[] }) {
  return (
    <div className="max-w-3xl space-y-3">
      {items.map((faq) => (
        <details key={faq.question} name="faq" className="group rounded-2xl border border-mint-200 bg-white">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold [&::-webkit-details-marker]:hidden">
            {faq.question}
            <ChevronDown aria-hidden className="size-5 shrink-0 text-leaf transition-transform group-open:rotate-180" />
          </summary>
          <p className="px-5 pb-5 text-slate-body">{faq.answer}</p>
        </details>
      ))}
    </div>
  );
}
