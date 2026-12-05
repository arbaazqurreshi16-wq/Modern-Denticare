import Link from "next/link";
import { clinic, locations, navLinks } from "@/data/clinic";
import { displayPhone, telHref, whatsappHref } from "@/lib/links";
import { DirectionsLink, InstagramLink } from "./ExternalLinks";
import { container } from "./ui";

export function Footer() {
  return (
    <footer className="border-t border-mint-200 bg-mint-100 pb-40 pt-12 sm:pb-28">
      <div className={`${container} grid gap-8 sm:grid-cols-3`}>
        <div>
          <p className="text-lg font-bold">{clinic.name}</p>
          <p className="mt-2 text-slate-body">{clinic.tagline}</p>
        </div>
        <div>
          <h2 className="font-semibold">Visit</h2>
          {locations.map((l) => (
            <address key={l.id} className="mt-2 not-italic text-slate-body">
              {l.addressLines.map((line) => <span key={line} className="block">{line}</span>)}
              {l.city}, District {l.district} {l.postalCode}
              <span className="block"><DirectionsLink location={l} variant="text" /></span>
            </address>
          ))}
          <p className="mt-3"><a href={telHref} className="underline">{displayPhone}</a> · <a href={whatsappHref()} className="underline" target="_blank" rel="noopener noreferrer">WhatsApp</a></p>
          <p><InstagramLink variant="text" /></p>
        </div>
        <nav aria-label="Footer">
          <h2 className="font-semibold">Explore</h2>
          <ul className="mt-2 space-y-1">
            {[...navLinks, { href: "/book", label: "Book a visit" }, { href: "/credits", label: "Health references" }, { href: "/privacy", label: "Privacy" }].map((l) => (
              <li key={l.href}><Link href={l.href} className="inline-block py-1 text-slate-body hover:underline">{l.label}</Link></li>
            ))}
          </ul>
        </nav>
      </div>
      <p className={`${container} mt-8 text-sm text-slate-body`}>
        Health information here is general and does not replace an examination by a dentist. Treatment pictures are illustrations.
      </p>
    </footer>
  );
}
