import Link from "next/link";
import { CalendarCheck, MessageCircle, Phone } from "lucide-react";
import { telHref, whatsappHref } from "@/lib/links";

const item = "flex min-h-16 flex-col items-center justify-center gap-1 text-sm font-semibold text-leaf";

export function MobileActionBar() {
  return (
    <nav aria-label="Quick contact" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-mint-200 bg-white sm:hidden">
      <a href={telHref} className={item}><Phone aria-hidden className="size-5" /> Call</a>
      <a href={whatsappHref()} target="_blank" rel="noopener noreferrer" className={item}><MessageCircle aria-hidden className="size-5" /> WhatsApp</a>
      <Link href="/book" className={`${item} bg-leaf !text-white`}><CalendarCheck aria-hidden className="size-5" /> Book</Link>
    </nav>
  );
}
