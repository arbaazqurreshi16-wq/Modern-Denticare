import { UserRound } from "lucide-react";
import type { Doctor } from "@/data/clinic";

export function DoctorCard({ doctor, heading: Heading = "h2" }: { doctor: Doctor; heading?: "h2" | "h3" }) {
  return (
    <article className="flex h-full flex-col gap-6 rounded-2xl border border-mint-200 bg-white p-6 sm:flex-row sm:p-8">
      <span className="flex size-24 shrink-0 items-center justify-center rounded-full bg-mint-100 text-leaf"><UserRound aria-hidden className="size-12" /></span>
      <div>
        <Heading className="text-2xl font-bold">{doctor.name}</Heading>
        <p className="font-semibold text-leaf">{[doctor.role, doctor.qualifications].filter(Boolean).join(" · ")}</p>
        <p className="mt-3 max-w-2xl text-slate-body">{doctor.bio}</p>
        {doctor.languages.length > 0 && <p className="mt-3">Speaks {doctor.languages.join(", ")}</p>}
        {doctor.registrationNumber && <p className="mt-1 text-sm text-slate-body">Registration no. {doctor.registrationNumber}</p>}
      </div>
    </article>
  );
}
