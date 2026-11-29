"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { services } from "@/data/clinic";
import { ServiceCard } from "./ServiceCard";

export function ServiceExplorer() {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const results = services.filter((s) => [s.name, s.summary, ...s.signs].join(" ").toLowerCase().includes(q));

  return (
    <div>
      <label htmlFor="service-search" className="font-semibold">Search by treatment or symptom</label>
      <div className="relative mt-2 max-w-md">
        <Search aria-hidden className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-body" />
        <input id="service-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="For example: bleeding, missing tooth"
          className="min-h-12 w-full rounded-full border border-slate-400 bg-white pl-12 pr-4" />
      </div>
      <p role="status" className="mt-3 text-sm text-slate-body">
        {results.length ? `${results.length} treatment${results.length === 1 ? "" : "s"} shown` : "No match. Try another word, or call us and describe what you feel."}
      </p>
      <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {results.map((s) => <li key={s.slug}><ServiceCard service={s} /></li>)}
      </ul>
    </div>
  );
}
