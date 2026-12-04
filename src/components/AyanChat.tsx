"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { Brain, Lightbulb, RotateCcw, Send, Smile, ThumbsDown, ThumbsUp, Trash2, X } from "lucide-react";
import { assistant } from "@/data/clinic";
import { useUser } from "@/lib/supabase/session";
import { supabaseEnabled } from "@/lib/supabase/config";
import { openAyanEvent } from "@/lib/ayan/open";
import { limits, type BookingDraft, type ChatLink, type ChatMessage, type ChatReply } from "@/lib/ayan/types";
import { ChatBookingCard } from "./ChatBookingCard";

interface Item extends ChatMessage { links?: ChatLink[]; local?: boolean; urgent?: boolean; id?: string; rated?: "up" | "down"; booking?: BookingDraft; booked?: boolean }

const greeting: Item = { role: "assistant", content: assistant.greeting, local: true };
const chip = "min-h-11 rounded-full border border-leaf bg-white px-4 py-2 text-sm font-semibold text-leaf hover:bg-mint-100 disabled:opacity-50";

export function AyanChat() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([greeting]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [quiz, setQuiz] = useState<{ index: number; score: number } | null>(null);
  const [tip, setTip] = useState(0);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const session = useRef(0);
  const user = useUser();
  const uid = user?.id;
  const loadedFor = useRef<string | null>(null);

  // Bring back the saved conversation for a signed-in visitor.
  useEffect(() => {
    if (!open || !uid || loadedFor.current === uid) return;
    loadedFor.current = uid;
    void fetch("/api/chat/history").then((r) => (r.ok ? r.json() : { messages: [] })).then((data: { messages?: ChatMessage[] }) => {
      const saved = data.messages ?? [];
      if (saved.length) setItems((current) => (current.length === 1 ? [greeting, ...saved, { role: "assistant", content: "Welcome back! 😊 I remember our earlier chat. What would you like to ask?", local: true }] : current));
    }).catch(() => undefined);
  }, [open, uid]);

  async function forget() {
    if (!uid || !confirm("Delete your saved chats with AYAN?")) return;
    try {
      const response = await fetch("/api/chat/history", { method: "DELETE" });
      if (!response.ok) throw new Error("failed");
      reset();
    } catch {
      add({ role: "assistant", content: "I couldn’t delete your saved chats just now. Please try again in a moment.", local: true });
    }
  }

  useEffect(() => {
    if (open) input.current?.focus();
    else if (wasOpen.current) launcher.current?.focus();
    wasOpen.current = open;
  }, [open]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [items, busy, quiz, open]);

  const add = (...next: Item[]) => setItems((current) => [...current, ...next]);

  async function send(message: string) {
    const content = message.trim().slice(0, limits.chars);
    if (!content || busy) return;
    const current = session.current;
    const user: Item = { role: "user", content };
    // Quiz and tip messages stay in the browser and are not sent to the server.
    const history = [...items.filter((i) => !i.local), user].slice(-limits.messages)
      .map(({ role, content: c }) => ({ role, content: c.slice(0, role === "user" ? limits.chars : 2000) }));
    add(user);
    setText("");
    setBusy(true);
    let answer: Item;
    try {
      const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: history }), signal: AbortSignal.timeout(45_000) });
      const data = (await response.json().catch(() => ({}))) as Partial<ChatReply> & { error?: string };
      if (response.status === 429) throw new Error(data.error || "You’re quick! Please wait a moment, or call the clinic.");
      if (!response.ok || !data.reply) throw new Error();
      answer = { role: "assistant", content: data.reply, links: data.links, urgent: data.mode === "urgent", id: data.id, booking: data.booking };
    } catch (error) {
      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      const known = error instanceof Error && error.name === "Error" && error.message;
      answer = {
        role: "assistant",
        content: known || (offline ? "You seem to be offline. Please check your connection and try again, or call the clinic." : "I couldn’t connect just now. Please try again, or call the clinic."),
        links: [{ label: "Contact the clinic", href: "/contact" }],
        local: true,
      };
    }
    if (current !== session.current) return;
    add(answer);
    setBusy(false);
  }

  const onOpenRequest = useEffectEvent((event: Event) => {
    const question = (event as CustomEvent<string | undefined>).detail;
    setOpen(true);
    if (question) void send(question);
  });

  useEffect(() => {
    const listener = (event: Event) => onOpenRequest(event);
    window.addEventListener(openAyanEvent, listener);
    return () => window.removeEventListener(openAyanEvent, listener);
  }, []);

  // Thumbs up/down. The rating is kept on screen even if saving fails, so it never feels broken.
  function rate(index: number, value: "up" | "down") {
    const target = items[index];
    if (!target?.id || target.rated) return;
    setItems((current) => current.map((item, i) => (i === index ? { ...item, rated: value } : item)));
    void fetch("/api/chat/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: target.id, value }) }).catch(() => undefined);
  }

  function answerQuiz(choice: number) {
    if (!quiz) return;
    const q = assistant.quiz[quiz.index];
    const right = choice === q.answer;
    const score = quiz.score + (right ? 1 : 0);
    const next = quiz.index + 1;
    const done = next === assistant.quiz.length;
    add(
      { role: "user", content: q.options[choice], local: true },
      { role: "assistant", content: `${right ? "🎉 Correct!" : "Not quite."} ${q.why}${done ? `\n\nYou scored ${score} out of ${assistant.quiz.length}. ${score === assistant.quiz.length ? "Super smile! 🦷✨" : "Nice try! Play again any time."}` : `\n\n${assistant.quiz[next].question}`}`, local: true },
    );
    setQuiz(done ? null : { index: next, score });
  }

  function reset() {
    session.current++;
    setItems([greeting]);
    setQuiz(null);
    setBusy(false);
    input.current?.focus();
  }

  if (!open) {
    return (
      <button ref={launcher} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        className="fixed bottom-20 right-4 z-50 flex min-h-14 items-center gap-2 rounded-full border-2 border-white bg-leaf px-5 font-bold text-white shadow-lg transition-transform hover:scale-105 sm:bottom-6 sm:right-6">
        <Smile aria-hidden className="size-7 motion-safe:animate-bounce" /> Ask {assistant.name}
      </button>
    );
  }

  return (
    <div role="dialog" aria-labelledby="ayan-title" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      className="fixed inset-x-0 bottom-0 z-50 flex h-[100dvh] flex-col bg-white sm:inset-x-auto sm:bottom-6 sm:right-6 sm:h-[min(40rem,calc(100dvh-3rem))] sm:w-96 sm:rounded-2xl sm:border sm:border-mint-200 sm:shadow-2xl">
      <div className="flex items-center gap-3 bg-leaf p-4 text-white sm:rounded-t-2xl">
        <Smile aria-hidden className="size-9" />
        <div className="flex-1">
          <h2 id="ayan-title" className="text-lg font-bold">{assistant.name}</h2>
          <p className="text-sm">Automated tooth care helper</p>
        </div>
        {uid && <button type="button" onClick={forget} aria-label="Delete my saved chats" className="flex size-11 items-center justify-center rounded-full hover:bg-leaf-dark"><Trash2 aria-hidden className="size-5" /></button>}
        <button type="button" onClick={reset} aria-label="Start a new chat" className="flex size-11 items-center justify-center rounded-full hover:bg-leaf-dark"><RotateCcw aria-hidden className="size-5" /></button>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="flex size-11 items-center justify-center rounded-full hover:bg-leaf-dark"><X aria-hidden /></button>
      </div>

      <div ref={log} role="log" aria-live="polite" className="flex-1 space-y-3 overflow-y-auto overscroll-contain bg-mint-50 p-4">
        <p className="text-xs text-slate-body">{assistant.privacy}</p>
        <p className="text-xs text-slate-body">{uid ? "You are logged in, so your chats are saved and AYAN remembers them." : <>Want AYAN to remember you? <Link href="/login" onClick={() => setOpen(false)} className="font-semibold underline">Log in</Link> or <Link href="/signup" onClick={() => setOpen(false)} className="font-semibold underline">sign up</Link>.</>}</p>
        {items.map((item, i) => (
          <div key={i} className={item.role === "user" ? "flex justify-end" : ""}>
            <div className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 ${item.role === "user" ? "bg-leaf text-white" : item.urgent ? "border-2 border-amber-600 bg-amber-50" : "border border-mint-200 bg-white"}`}>
              <span className="sr-only">{item.role === "user" ? "You: " : `${assistant.name}: `}</span>
              {item.content}
              {item.links && item.links.length > 0 && (
                <span className="mt-3 flex flex-wrap gap-2">
                  {item.links.map((l) => l.href.startsWith("/")
                    ? <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className={`${chip} inline-flex items-center`}>{l.label}</Link>
                    : <a key={l.href} href={l.href} {...(l.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={`${chip} inline-flex items-center`}>{l.label}</a>)}
                </span>
              )}
              {item.role === "assistant" && item.id && (
                <span className="mt-3 flex items-center gap-1 border-t border-mint-200 pt-2" role="group" aria-label="Was this answer helpful?">
                  <span className="mr-1 text-xs text-slate-body">{item.rated ? "Thanks for the feedback!" : "Helpful?"}</span>
                  {!item.rated || item.rated === "up" ? <button type="button" onClick={() => rate(i, "up")} disabled={Boolean(item.rated)} aria-pressed={item.rated === "up"} aria-label="Helpful answer" className="flex size-11 items-center justify-center rounded-full hover:bg-mint-100 disabled:hover:bg-transparent"><ThumbsUp aria-hidden className={`size-5 ${item.rated === "up" ? "fill-leaf text-leaf" : ""}`} /></button> : null}
                  {!item.rated || item.rated === "down" ? <button type="button" onClick={() => rate(i, "down")} disabled={Boolean(item.rated)} aria-pressed={item.rated === "down"} aria-label="Not helpful" className="flex size-11 items-center justify-center rounded-full hover:bg-mint-100 disabled:hover:bg-transparent"><ThumbsDown aria-hidden className={`size-5 ${item.rated === "down" ? "fill-leaf text-leaf" : ""}`} /></button> : null}
                </span>
              )}
            </div>
            {/* Saving needs the database. Without it the links above lead to the form and WhatsApp. */}
            {item.booking && supabaseEnabled && (
              <div className="mt-2">
                <ChatBookingCard draft={item.booking} sent={item.booked} onSent={() => setItems((current) => current.map((x) => (x === item || x.booking === item.booking ? { ...x, booked: true } : x)))} />
              </div>
            )}
          </div>
        ))}
        {busy && <p className="text-slate-body motion-safe:animate-pulse">{assistant.name} is typing…</p>}
      </div>

      <div className="border-t border-mint-200 p-3">
        <div className="flex gap-2 overflow-x-auto p-1 pb-3 [&>button]:shrink-0">
          {quiz ? (
            <>
              {assistant.quiz[quiz.index].options.map((option, i) => <button key={option} type="button" className={chip} onClick={() => answerQuiz(i)}>{option}</button>)}
              <button type="button" className={chip} onClick={() => setQuiz(null)}>Stop quiz</button>
            </>
          ) : (
            <>
              <button type="button" className={`${chip} inline-flex items-center gap-1`} disabled={busy} onClick={() => { setQuiz({ index: 0, score: 0 }); add({ role: "assistant", content: `Quiz time! 🦷\n\n${assistant.quiz[0].question}`, local: true }); }}><Brain aria-hidden className="size-4" /> Tooth quiz</button>
              <button type="button" className={`${chip} inline-flex items-center gap-1`} disabled={busy} onClick={() => { add({ role: "assistant", content: `💡 ${assistant.tips[tip]}`, local: true }); setTip((tip + 1) % assistant.tips.length); }}><Lightbulb aria-hidden className="size-4" /> Tip</button>
              {assistant.suggestions.slice(0, 3).map((s) => <button key={s} type="button" className={chip} disabled={busy} onClick={() => send(s)}>{s}</button>)}
            </>
          )}
        </div>
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); send(text); }} className="flex gap-2">
          <label htmlFor="ayan-input" className="sr-only">Message {assistant.name}</label>
          <input id="ayan-input" ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={limits.chars} autoComplete="off" placeholder="Type your question" className="min-h-12 min-w-0 flex-1 rounded-full border border-slate-500 px-4" />
          <button type="submit" disabled={busy || !text.trim()} aria-label="Send message" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-leaf text-white disabled:opacity-50"><Send aria-hidden className="size-5" /></button>
        </form>
      </div>
    </div>
  );
}
