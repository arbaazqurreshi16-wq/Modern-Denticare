import { BadgeCheck, HandHeart, MessagesSquare, Microscope, ShieldCheck, UserRoundCheck, type LucideIcon } from "lucide-react";
import type { Claim } from "@/data/clinic";

const icons: Record<Claim["icon"], LucideIcon> = {
  dentist: BadgeCheck, hygiene: ShieldCheck, transparent: MessagesSquare,
  equipment: Microscope, comfort: HandHeart, firstVisit: UserRoundCheck,
};

export function ClaimList({ items, className }: { items: Claim[]; className: string }) {
  return (
    <ul className={`grid gap-4 ${className}`}>
      {items.map(({ icon, title, text, confirmed }) => {
        const Icon = icons[icon];
        return (
          <li key={title} className="flex gap-4 rounded-2xl border border-mint-200 bg-white p-5">
            <Icon aria-hidden className="size-8 shrink-0 text-leaf" />
            <div>
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="mt-1 text-slate-body">{text}</p>
              {!confirmed && <p className="mt-2 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">Draft: clinic to confirm</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
