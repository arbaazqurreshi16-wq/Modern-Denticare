"use client";

import { useSyncExternalStore } from "react";
import type { OpeningHours } from "@/data/clinic";
import { openStatus } from "@/lib/hours";

const subscribe = (onChange: () => void) => {
  const id = setInterval(onChange, 30_000);
  return () => clearInterval(id);
};

/** Rendered in the browser only, so a statically built page never shows a stale status. */
export function OpenStatus({ hours }: { hours: OpeningHours }) {
  const label = useSyncExternalStore(subscribe, () => openStatus(hours).label, () => "");
  const open = label.startsWith("Open");
  return (
    <p className="inline-flex min-h-9 items-center gap-2 rounded-full border border-mint-200 bg-white px-4 py-1.5 text-sm font-semibold">
      <span aria-hidden className={`size-2.5 rounded-full ${open ? "bg-green-600" : "bg-slate-400"}`} />
      {label || "Checking today’s timings"}
    </p>
  );
}
