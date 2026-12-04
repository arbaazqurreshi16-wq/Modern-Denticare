import type { MetadataRoute } from "next";
import { clinic, navLinks, services } from "@/data/clinic";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [...navLinks.map((l) => l.href), "/book", "/credits", "/privacy", ...services.map((s) => `/services/${s.slug}`)];
  return paths.map((path) => ({ url: new URL(path, clinic.siteUrl).toString() }));
}
