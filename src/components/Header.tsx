"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CalendarCheck, Menu, X } from "lucide-react";
import { clinic, navLinks, photos } from "@/data/clinic";
import { AuthLinks } from "./AuthLinks";
import { buttonStyles, container } from "./ui";

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  const links = navLinks.map((l) => (
    <li key={l.href}>
      <Link href={l.href} onClick={() => setOpen(false)} aria-current={isActive(l.href) ? "page" : undefined}
        className="block rounded-lg px-3 py-2.5 font-medium hover:bg-mint-100 aria-[current=page]:bg-mint-100 aria-[current=page]:text-leaf">
        {l.label}
      </Link>
    </li>
  ));

  return (
    <header className="sticky top-0 z-40 border-b border-mint-200 bg-white" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <div className={`${container} flex h-18 items-center justify-between gap-3`}>
        <Link href="/" onClick={() => setOpen(false)} className="flex items-center gap-2 text-lg font-bold">
          <Image src={photos.profile.src} alt="" width={44} height={44} className="size-11 rounded-full border-2 border-leaf object-cover" />
          {clinic.name}
        </Link>
        <nav aria-label="Main" className="hidden lg:block"><ul className="flex items-center gap-1">{links}</ul></nav>
        <div className="flex items-center gap-2">
          <AuthLinks />
          <Link href="/book" className={`${buttonStyles.primary} max-sm:!hidden`}>
            <CalendarCheck aria-hidden className="size-5" /> Book Appointment
          </Link>
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="mobile-menu"
            className="flex size-12 items-center justify-center rounded-lg border border-mint-200 lg:hidden">
            {open ? <X aria-hidden /> : <Menu aria-hidden />}
            <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
          </button>
        </div>
      </div>
      {open && (
        <nav id="mobile-menu" aria-label="Mobile" className="border-t border-mint-200 lg:hidden">
          <ul className={`${container} py-3`}>
            {links}
            <AuthLinks mobile onNavigate={() => setOpen(false)} />
            <li><Link href="/book" onClick={() => setOpen(false)} className={`${buttonStyles.primary} mt-2 w-full`}>Book Appointment</Link></li>
          </ul>
        </nav>
      )}
    </header>
  );
}
