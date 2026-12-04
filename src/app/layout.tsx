import type { Metadata, Viewport } from "next";
import { AyanChat } from "@/components/AyanChat";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { MovingBanner } from "@/components/MovingBanner";
import { MobileActionBar } from "@/components/MobileActionBar";
import { clinic, contact, locations } from "@/data/clinic";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(clinic.siteUrl),
  title: { default: `${clinic.name} | Dental Clinic in ${locations[0].city}`, template: `%s | ${clinic.name}` },
  description: clinic.description,
  openGraph: { siteName: clinic.name, locale: "en_IN", type: "website" },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": locations.map((l) => ({
    "@type": "Dentist",
    name: l.name,
    telephone: `+${contact.countryCode}${contact.phone}`,
    address: {
      "@type": "PostalAddress",
      streetAddress: l.addressLines.join(", "),
      addressLocality: l.city,
      addressRegion: l.state,
      postalCode: l.postalCode,
      addressCountry: "IN",
    },
    openingHoursSpecification: Object.entries(l.hours).flatMap(([day, slot]) =>
      slot ? [{ "@type": "OpeningHoursSpecification", dayOfWeek: day, opens: slot.open, closes: slot.close }] : [],
    ),
  })),
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" data-scroll-behavior="smooth">
      <body className="antialiased" suppressHydrationWarning>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-leaf focus:px-4 focus:py-3 focus:text-white">Skip to content</a>
        <Header />
        <MovingBanner />
        <main id="main">{children}</main>
        <Footer />
        <MobileActionBar />
        <AyanChat />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      </body>
    </html>
  );
}