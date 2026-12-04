import type { Metadata } from "next";
import { ButtonLink, ContactButtons, PageHeader, Section } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <PageHeader title="Page not found" intro="The page you were looking for is not here. It may have moved, or the address may have a typing mistake." />
      <Section>
        <div className="max-w-xl space-y-6">
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/">Go to the home page</ButtonLink>
            <ButtonLink href="/services" variant="secondary">See treatments</ButtonLink>
            <ButtonLink href="/book" variant="secondary">Request an appointment</ButtonLink>
          </div>
          <p className="text-lg">Need help finding something? Call or WhatsApp us.</p>
          <ContactButtons />
        </div>
      </Section>
    </>
  );
}
