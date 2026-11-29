import { TriangleAlert } from "lucide-react";
import { urgentAdvice } from "@/data/clinic";
import { displayPhone, telHref } from "@/lib/links";

export function UrgentNotice() {
  return (
    <aside className="rounded-2xl border-2 border-amber-600 bg-amber-50 p-6">
      <h2 className="flex items-center gap-2 text-xl font-bold">
        <TriangleAlert aria-hidden className="size-6 shrink-0 text-amber-700" /> {urgentAdvice.title}
      </h2>
      <p className="mt-3">{urgentAdvice.text}</p>
      <p className="mt-3 font-semibold">{urgentAdvice.emergency}</p>
      <p className="mt-3">
        Clinic: <a href={telHref} className="font-bold underline">{displayPhone}</a>
        {" · "}
        <a href={urgentAdvice.source.url} className="underline" target="_blank" rel="noopener noreferrer">Source</a>
      </p>
    </aside>
  );
}
