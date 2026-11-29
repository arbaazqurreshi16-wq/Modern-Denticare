import Image from "next/image";
import Link from "next/link";
import { MessageCircle, Phone } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import type { Photo } from "@/data/clinic";
import { displayPhone, telHref, whatsappHref } from "@/lib/links";

export const container = "mx-auto w-full max-w-6xl px-4 sm:px-6";

const base = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 py-3 text-base font-semibold transition-colors";
export const buttonStyles = {
  primary: `${base} bg-leaf text-white hover:bg-leaf-dark`,
  secondary: `${base} border-2 border-leaf bg-white text-leaf hover:bg-mint-100`,
};

export function ButtonLink({ variant = "primary", ...props }: ComponentProps<typeof Link> & { variant?: keyof typeof buttonStyles }) {
  return <Link {...props} className={buttonStyles[variant]} />;
}

export function ContactButtons() {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      <a href={telHref} className={buttonStyles.primary}>
        <Phone aria-hidden className="size-5" /> Call {displayPhone}
      </a>
      <a href={whatsappHref()} target="_blank" rel="noopener noreferrer" className={buttonStyles.secondary}>
        <MessageCircle aria-hidden className="size-5" /> WhatsApp us
      </a>
    </div>
  );
}

export function Section({ title, intro, tinted, children }: { title?: string; intro?: string; tinted?: boolean; children: ReactNode }) {
  return (
    <section className={tinted ? "bg-mint-50 py-14 sm:py-20" : "py-14 sm:py-20"}>
      <div className={container}>
        {title && <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h2>}
        {intro && <p className="mt-3 max-w-2xl text-lg text-slate-body">{intro}</p>}
        <div className={title ? "mt-8" : ""}>{children}</div>
      </div>
    </section>
  );
}

export function PageHeader({ title, intro }: { title: string; intro: string }) {
  return (
    <header className="border-b border-mint-200 bg-mint-100 py-12 sm:py-16">
      <div className={container}>
        <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-4 max-w-2xl text-lg text-slate-body">{intro}</p>
      </div>
    </header>
  );
}

export function PhotoFrame({ photo, priority, sizes, className = "aspect-[4/3]" }: { photo: Photo; priority?: boolean; sizes: string; className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-2xl bg-mint-100 ${className}`}>
      <Image src={photo.src} alt={photo.alt} fill sizes={sizes} preload={priority} className="object-cover" />
    </div>
  );
}
