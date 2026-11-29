import { contact, type Location } from "@/data/clinic";

export const telHref = `tel:+${contact.countryCode}${contact.phone}`;

export const displayPhone = `+${contact.countryCode} ${contact.phone.slice(0, 5)} ${contact.phone.slice(5)}`;

export const whatsappHref = (message: string = contact.whatsappGreeting) =>
  `https://wa.me/${contact.countryCode}${contact.whatsapp}?text=${encodeURIComponent(message)}`;

export const mapHref = (location: Location) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location.mapQuery)}${location.googlePlaceId ? `&query_place_id=${location.googlePlaceId}` : ""}`;

export const mapEmbedSrc = (location: Location) =>
  `https://www.google.com/maps?q=${encodeURIComponent(location.mapQuery)}&output=embed`;
