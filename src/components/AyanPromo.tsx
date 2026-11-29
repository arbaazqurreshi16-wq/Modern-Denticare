"use client";

import { MessageCircleQuestion, Smile } from "lucide-react";
import { assistant } from "@/data/clinic";
import { openAyan } from "@/lib/ayan/open";
import { Section, buttonStyles } from "./ui";

export function AyanPromo() {
  return (
    <Section>
      <div className="rounded-2xl border-2 border-leaf bg-mint-50 p-6 sm:p-8">
        <div className="flex items-center gap-4">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-leaf text-white"><Smile aria-hidden className="size-9" /></span>
          <h2 className="text-2xl font-bold sm:text-3xl">Chat with {assistant.name}</h2>
        </div>
        <p className="mt-4 max-w-2xl text-lg text-slate-body">Ask about treatments, timings or booking. {assistant.name} is an automated helper, not a dentist.</p>
        <ul className="mt-5 flex flex-wrap gap-3">
          {assistant.suggestions.map((question) => (
            <li key={question}>
              <button type="button" onClick={() => openAyan(question)} className="min-h-11 rounded-full border border-leaf bg-white px-4 py-2 font-semibold text-leaf hover:bg-mint-100">{question}</button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => openAyan()} className={`${buttonStyles.primary} mt-6`}>
          <MessageCircleQuestion aria-hidden className="size-5" /> Start chatting
        </button>
      </div>
    </Section>
  );
}
