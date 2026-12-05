import { Camera, MapPin, Navigation } from "lucide-react";
import { clinic, social, type Location } from "@/data/clinic";
import { directionsHref, instagramHandle, instagramHref, mapHref } from "@/lib/links";
import { buttonStyles } from "./ui";

const external = { target: "_blank", rel: "noopener noreferrer" } as const;
const textLink = "inline-flex min-h-11 items-center gap-2 font-semibold text-leaf underline";
const NewTab = () => <span className="sr-only"> (opens in a new tab)</span>;

export function DirectionsLink({ location, variant = "secondary" }: { location: Location; variant?: keyof typeof buttonStyles | "text" }) {
  return (
    <a href={directionsHref(location)} {...external} className={variant === "text" ? textLink : buttonStyles[variant]}>
      <Navigation aria-hidden className="size-5" /> Get Directions<NewTab />
    </a>
  );
}

export function MapsLink({ location }: { location: Location }) {
  return (
    <a href={mapHref(location)} {...external} className={buttonStyles.secondary}>
      <MapPin aria-hidden className="size-5" /> Open in Google Maps<NewTab />
    </a>
  );
}

/** Renders nothing until a valid Instagram name is set in clinic.ts. A plain link: no embed, no tracking. */
export function InstagramLink({ profile = social.instagram, variant = "secondary" }: { profile?: string; variant?: keyof typeof buttonStyles | "text" }) {
  const href = instagramHref(profile);
  if (!href) return null;
  return (
    <a href={href} {...external} className={variant === "text" ? textLink : buttonStyles[variant]}>
      <Camera aria-hidden className="size-5 shrink-0" /> <span className="min-w-0 break-words text-center">Instagram @{instagramHandle(profile)}</span><NewTab />
    </a>
  );
}

export function InstagramPromo({ profile = social.instagram }: { profile?: string }) {
  if (!instagramHref(profile)) return null;
  return (
    <section aria-labelledby="instagram-heading" className="rounded-2xl bg-mint-100 p-6">
      <h2 id="instagram-heading" className="text-2xl font-bold">Follow us on Instagram</h2>
      <p className="mb-4 mt-2 text-slate-body">See updates from {clinic.name}.</p>
      <InstagramLink profile={profile} variant="primary" />
    </section>
  );
}
