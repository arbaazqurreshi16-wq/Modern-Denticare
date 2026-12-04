"use client";

import { useEffect } from "react";
import { RotateCw } from "lucide-react";
import { ButtonLink, ContactButtons, PageHeader, Section, buttonStyles } from "@/components/ui";

/** Shown when a page fails while rendering. The header, footer and chat stay available. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Page error:", error.digest ?? error.message);
  }, [error]);

  return (
    <>
      <PageHeader title="Something went wrong" intro="Sorry about that. The page could not be shown. Your information was not lost." />
      <Section>
        <div className="max-w-xl space-y-6">
          <p className="text-lg">Please try again. If it keeps happening, call or WhatsApp the clinic.</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={reset} className={buttonStyles.primary}><RotateCw aria-hidden className="size-5" /> Try again</button>
            <ButtonLink href="/" variant="secondary">Go to the home page</ButtonLink>
          </div>
          <ContactButtons />
          {error.digest && <p className="text-sm text-slate-body">Reference: {error.digest}</p>}
        </div>
      </Section>
    </>
  );
}
