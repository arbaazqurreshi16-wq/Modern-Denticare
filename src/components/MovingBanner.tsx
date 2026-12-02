"use client";

import { useState } from "react";
import { Pause, Play, Sparkle } from "lucide-react";
import { bannerMessages } from "@/data/clinic";

/** The list is drawn twice so the loop has no visible gap. */
function Group({ copy }: { copy?: boolean }) {
  return (
    <ul aria-hidden={copy || undefined}
      className={`flex min-w-full shrink-0 items-center justify-around ${copy ? "motion-reduce:hidden" : "motion-reduce:flex-wrap motion-reduce:justify-center"}`}>
      {bannerMessages.map((message) => (
        <li key={message} className="flex items-center gap-8 px-4 motion-safe:whitespace-nowrap">
          {message}
          <Sparkle aria-hidden className="size-4 shrink-0 text-mint-200" />
        </li>
      ))}
    </ul>
  );
}

export function MovingBanner() {
  const [paused, setPaused] = useState(false);
  return (
    <section aria-label="Clinic highlights" className="flex items-center bg-leaf text-lg font-semibold text-white">
      <div className="group min-w-0 flex-1 overflow-hidden py-3">
        <div className={`flex w-max animate-marquee group-hover:[animation-play-state:paused] motion-reduce:w-full motion-reduce:animate-none ${paused ? "[animation-play-state:paused]" : ""}`}>
          <Group />
          <Group copy />
        </div>
      </div>
      <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? "Play moving banner" : "Pause moving banner"}
        className="flex size-12 shrink-0 items-center justify-center border-l border-white/30 hover:bg-leaf-dark focus-visible:!outline-white focus-visible:!-outline-offset-4 motion-reduce:hidden">
        {paused ? <Play aria-hidden className="size-5" /> : <Pause aria-hidden className="size-5" />}
      </button>
    </section>
  );
}
