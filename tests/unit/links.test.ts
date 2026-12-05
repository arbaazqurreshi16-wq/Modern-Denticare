import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DirectionsLink, InstagramLink, InstagramPromo, MapsLink } from "@/components/ExternalLinks";
import { locations, social } from "@/data/clinic";
import { directionsHref, instagramHandle, instagramHref, mapHref } from "@/lib/links";

const [clinicLocation] = locations;

describe("Google Maps links", () => {
  it("builds a directions link to the clinic's listing", () => {
    const url = new URL(directionsHref(clinicLocation));
    expect(url.origin + url.pathname).toBe("https://www.google.com/maps/dir/");
    expect(Object.fromEntries(url.searchParams)).toEqual({ api: "1", destination: clinicLocation.mapQuery, destination_place_id: clinicLocation.googlePlaceId });
  });
  it("still works without a place ID and encodes the address", () => {
    const url = directionsHref({ ...clinicLocation, mapQuery: "A & B, Road #2", googlePlaceId: undefined });
    expect(url).toBe("https://www.google.com/maps/dir/?api=1&destination=A%20%26%20B%2C%20Road%20%232");
  });
  it("keeps the listing link separate", () => {
    expect(mapHref(clinicLocation)).toContain("/maps/search/?api=1&query=");
  });
});

describe("Instagram profile names", () => {
  it.each(["clinic.name_1", "@clinic.name_1", " https://www.instagram.com/clinic.name_1/ ", "instagram.com/clinic.name_1?igsh=abc"])("reads '%s'", (value) => {
    expect(instagramHandle(value)).toBe("clinic.name_1");
    expect(instagramHref(value)).toBe("https://www.instagram.com/clinic.name_1/");
  });
  it.each(["", "  ", "@", "two words", "a".repeat(31), ".name", "name.", "na..me", "p", "https://www.instagram.com/p/abc123/", "https://evil.example/clinic", "javascript:alert(1)", "name/../x"])("rejects '%s'", (value) => {
    expect(instagramHref(value)).toBeNull();
  });
  it("points to the clinic's profile, without tracking parameters", () => {
    expect(instagramHref(social.instagram)).toBe("https://www.instagram.com/modern_denticare/");
    expect(instagramHref("https://www.instagram.com/modern_denticare?utm_source=qr&xtok=abc")).toBe("https://www.instagram.com/modern_denticare/");
  });
  it("has a valid or empty value in clinic.ts, so a typo cannot hide the link unnoticed", () => {
    expect(social.instagram === "" || instagramHref(social.instagram) !== null).toBe(true);
  });
});

describe("external link components", () => {
  it.each([DirectionsLink, MapsLink])("opens maps safely in a new tab", (Link) => {
    const html = renderToStaticMarkup(createElement(Link, { location: clinicLocation }));
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("opens in a new tab");
  });
  it("shows the Instagram link and promotion only for a valid name", () => {
    const html = renderToStaticMarkup(createElement(InstagramPromo, { profile: "@sample_name" }));
    expect(html).toContain('href="https://www.instagram.com/sample_name/"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("@sample_name");
    expect(renderToStaticMarkup(createElement(InstagramPromo, { profile: "" }))).toBe("");
    expect(renderToStaticMarkup(createElement(InstagramLink, { profile: "not valid" }))).toBe("");
  });
});
