"use client";

import "./globals.css";
import { useEffect } from "react";
import { clinic, contact } from "@/data/clinic";

/**
 * Last-resort screen when the root layout itself fails. It replaces the whole page,
 * so it brings its own <html>/<body> and uses plain elements only.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Global error:", error.digest ?? error.message);
  }, [error]);

  const phone = `+${contact.countryCode}${contact.phone}`;
  return (
    <html lang="en-IN">
      <body className="antialiased">
        <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 px-6 py-12">
          <p className="text-xl font-bold text-leaf">{clinic.name}</p>
          <h1 className="text-3xl font-bold tracking-tight">Something went wrong</h1>
          <p className="text-lg text-slate-body">Sorry, the website could not load properly. Please try again. If it keeps happening, call the clinic.</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={reset} className="inline-flex min-h-12 items-center justify-center rounded-full bg-leaf px-6 py-3 font-semibold text-white hover:bg-leaf-dark">Try again</button>
            <a href={`tel:${phone}`} className="inline-flex min-h-12 items-center justify-center rounded-full border-2 border-leaf bg-white px-6 py-3 font-semibold text-leaf hover:bg-mint-100">Call the clinic</a>
          </div>
        </main>
      </body>
    </html>
  );
}
