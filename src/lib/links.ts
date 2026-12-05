import { contact, type Location } from "@/data/clinic";

export const telHref = `tel:+${contact.countryCode}${contact.phone}`;

export const displayPhone = `+${contact.countryCode} ${contact.phone.slice(0, 5)} ${contact.phone.slice(5)}`;

export const whatsappHref = (message: string = contact.whatsappGreeting) =>
  `https://wa.me/${contact.countryCode}${contact.whatsapp}?text=${encodeURIComponent(message)}`;

export const mapHref = (location: Location) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location.mapQuery)}${location.googlePlaceId ? `&query_place_id=${location.googlePlaceId}` : ""}`;

/** Opens Google Maps ready to navigate to the clinic. `mapHref` opens the clinic's listing instead. */
export const directionsHref = (location: Location) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(location.mapQuery)}${location.googlePlaceId ? `&destination_place_id=${location.googlePlaceId}` : ""}`;

/** Instagram paths that are not profiles. */
const notProfiles = ["p", "reel", "reels", "explore", "stories", "accounts"];

/** The profile name from "name", "@name" or a profile address. Null if it is not a valid Instagram profile. */
export function instagramHandle(value: string): string | null {
  const name = value.trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/[?#].*$/, "").replace(/\/+$/, "").replace(/^@/, "");
  return /^(?!\.)(?!.*\.\.)(?!.*\.$)[A-Za-z0-9._]{1,30}$/.test(name) && !notProfiles.includes(name.toLowerCase()) ? name : null;
}

export function instagramHref(value: string): string | null {
  const name = instagramHandle(value);
  return name ? `https://www.instagram.com/${name}/` : null;
}

export const mapEmbedSrc = (location: Location) =>
  `https://www.google.com/maps?q=${encodeURIComponent(location.mapQuery)}&output=embed`;
