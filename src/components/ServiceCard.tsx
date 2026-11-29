import Link from "next/link";
import { Anchor, ArrowRight, Crown, HeartPulse, Scissors, Search, ShieldPlus, Smile, Sparkles, type LucideIcon } from "lucide-react";
import type { Service } from "@/data/clinic";

const icons: Record<Service["icon"], LucideIcon> = {
  checkup: Search, filling: ShieldPlus, rootCanal: HeartPulse, extraction: Scissors, gum: Sparkles,
  crown: Crown, denture: Smile, implant: Anchor, whitening: Sparkles,
};

export function ServiceCard({ service, heading: Heading = "h3" }: { service: Service; heading?: "h3" | "h4" }) {
  const Icon = icons[service.icon];
  return (
    <Link href={`/services/${service.slug}`} className="group flex h-full flex-col rounded-2xl border border-mint-200 bg-white p-6 transition-colors hover:border-leaf">
      <span className="flex size-12 items-center justify-center rounded-xl bg-mint-100 text-leaf">
        <Icon aria-hidden className="size-6" />
      </span>
      <Heading className="mt-4 text-xl font-semibold">{service.name}</Heading>
      <p className="mt-2 flex-1 text-slate-body">{service.summary}</p>
      <span className="mt-4 inline-flex items-center gap-1 font-semibold text-leaf">
        What happens <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-1" />
      </span>
    </Link>
  );
}
