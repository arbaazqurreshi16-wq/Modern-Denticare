import "server-only";
import { createHash } from "node:crypto";
import { clinic, locations } from "@/data/clinic";
import { aiReply } from "@/lib/ayan/ai";
import { basicReply } from "@/lib/ayan/basic";
import { createRateLimiter } from "@/lib/ayan/ratelimit";
import { isUrgent, urgentReply } from "@/lib/ayan/tools";
import type { ChatLink, ChatMessage } from "@/lib/ayan/types";
import { directionsHref, displayPhone } from "@/lib/links";
import { getPublicClient } from "@/lib/supabase/server";
import { formatForWhatsApp, sendWhatsAppTextMessage, truncateCleanly } from "./client";

/* ---------- Reading the webhook ---------- */

export interface Incoming {
  /** Meta's message id (wamid). */
  id: string;
  /** Who to reply to: a phone number, or a business-scoped user ID when there is none. */
  replyTo: string;
  /** A stable id for this person, used only to limit the rate and keep the last few turns in memory. */
  sender: string;
  phoneNumberId: string;
  kind: "text" | "unsupported";
  text: string;
}

const maxIncomingChars = 1000;
const maxPerWebhook = 10;
/** Message types that never get a reply. */
const silent = new Set(["reaction", "system", "request_welcome", "ephemeral"]);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, maxIncomingChars);

function readText(message: Record<string, unknown>): string | null {
  switch (message.type) {
    case "text": return isObject(message.text) ? clean(str(message.text.body)) : "";
    case "interactive": {
      const i = isObject(message.interactive) ? message.interactive : {};
      const reply = isObject(i.button_reply) ? i.button_reply : isObject(i.list_reply) ? i.list_reply : {};
      return clean(str(reply.title));
    }
    case "button": return isObject(message.button) ? clean(str(message.button.text)) : ""; // quick reply on a template
    default: return null;
  }
}

/** Reads a webhook body without trusting its shape. Status updates and unknown fields give nothing. */
export function parseWebhook(payload: unknown, expectedPhoneNumberId = ""): Incoming[] {
  if (!isObject(payload) || payload.object !== "whatsapp_business_account" || !Array.isArray(payload.entry)) return [];
  const found: Incoming[] = [];
  for (const entry of payload.entry) {
    for (const change of isObject(entry) && Array.isArray(entry.changes) ? entry.changes : []) {
      if (!isObject(change) || change.field !== "messages" || !isObject(change.value) || !Array.isArray(change.value.messages)) continue;
      const metadata = isObject(change.value.metadata) ? change.value.metadata : {};
      const phoneNumberId = expectedPhoneNumberId || str(metadata.phone_number_id);
      if (expectedPhoneNumberId && str(metadata.phone_number_id) !== expectedPhoneNumberId) continue; // meant for another number
      for (const message of change.value.messages) {
        if (!isObject(message) || silent.has(str(message.type))) continue;
        const id = str(message.id);
        const phone = str(message.from).replace(/\D/g, "");
        const bsuid = str(message.from_user_id);
        const replyTo = phone || bsuid;
        if (!/^wamid\.[\w+/=.-]{8,300}$/.test(id) || !replyTo || !phoneNumberId) continue;
        const text = readText(message);
        if (text === "") continue; // empty text, nothing to answer
        found.push({ id, replyTo, sender: bsuid || phone, phoneNumberId, kind: text === null ? "unsupported" : "text", text: text ?? "" });
      }
    }
  }
  return found.slice(0, maxPerWebhook);
}

/* ---------- Never answer the same message twice ---------- */

const seenHere = new Map<string, number>();
const seenFor = 24 * 60 * 60_000;

/**
 * True the first time a message id is seen, false after. Meta retries a webhook it thinks failed.
 * Remembered in memory, and in Supabase (`claim_whatsapp_message`) so other server instances know too.
 * Only a hash of the id is stored, because an id can contain the sender's phone number.
 */
export async function claimMessage(id: string, now = Date.now()): Promise<boolean> {
  const hash = createHash("sha256").update(id).digest("hex");
  if (seenHere.size > 5000) { for (const [k, t] of seenHere) if (now - t > seenFor) seenHere.delete(k); if (seenHere.size > 5000) seenHere.clear(); }
  if (seenHere.has(hash)) return false;
  seenHere.set(hash, now);
  const client = getPublicClient();
  if (!client) return true;
  try {
    const { data, error } = await client.rpc("claim_whatsapp_message", { p_hash: hash });
    if (error) throw new Error(error.message);
    return data !== false;
  } catch (error) {
    // A database problem must not silence the clinic: answer, and accept a rare repeat.
    console.error("whatsapp dedupe skipped:", error instanceof Error ? error.message : error);
    return true;
  }
}

/* ---------- Asking Ayan ---------- */

// Per server instance. The last few turns, so "and on Sunday?" makes sense. Kept for 30 minutes, never stored.
const recent = new Map<string, { at: number; messages: ChatMessage[] }>();
const memoryFor = 30 * 60_000;
const keepMessages = 6;
const perSender = createRateLimiter({ limit: 10, windowMs: 60_000 });

const absolute = (href: string) => (href.startsWith("/") ? new URL(href, clinic.siteUrl).toString() : href);

/** Links as plain lines, since WhatsApp makes web addresses tappable. */
export function linkLines(links: ChatLink[]): string {
  const lines = links
    .filter((l) => !/wa\.me/.test(l.href)) // they are already in WhatsApp with the clinic
    .map((l) => (l.href.startsWith("tel:") ? `${l.label}: ${l.href.slice(4)}` : `${l.label}: ${absolute(l.href)}`));
  return [...new Set(lines)].slice(0, 3).join("\n");
}

export interface Answer { reply: string; links: ChatLink[]; mode: "ai" | "basic" | "urgent" }

/** Urgent advice first and without a model, then Ayan, then keyword answers. */
export async function askAyan(messages: ChatMessage[]): Promise<Answer> {
  const text = messages[messages.length - 1].content;
  if (isUrgent(text)) return { ...urgentReply, mode: "urgent" };
  let topics: string[] = [];
  let answer: Omit<Answer, "mode">;
  let mode: Answer["mode"] = "basic";
  try {
    if (!process.env.ANTHROPIC_API_KEY) throw new Error("no key");
    const start = messages.findIndex((m) => m.role === "user");
    const { topics: used, ...ai } = await aiReply(messages.slice(start), { channel: "whatsapp" });
    answer = ai; topics = used; mode = "ai";
  } catch (error) {
    if (process.env.ANTHROPIC_API_KEY) console.error("whatsapp AI error:", error instanceof Error ? error.message : error);
    const { topic, ...basic } = basicReply(text);
    answer = basic; topics = topic ? [topic] : [];
  }
  const links = [...answer.links];
  // Anyone asking about the clinic's place, hours or a visit gets the map link.
  if (topics.some((t) => t === "clinic-info" || t === "booking") && !links.some((l) => l.href.includes("google.com/maps"))) {
    links.push({ label: "Directions on Google Maps", href: directionsHref(locations[0]) });
  }
  return { reply: answer.reply, links, mode };
}

export const unsupportedReply = `Thank you for your message. I can read text messages only, so please type your question. For anything else, please call the clinic on ${displayPhone}.`;

export function composeReply({ reply, links }: Pick<Answer, "reply" | "links">) {
  const extra = linkLines(links);
  return truncateCleanly([formatForWhatsApp(reply), extra].filter(Boolean).join("\n\n"));
}

/* ---------- The whole job ---------- */

export interface Config { phoneNumberId: string; accessToken: string }
export const whatsappConfig = (): Config => ({ phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "", accessToken: process.env.WHATSAPP_ACCESS_TOKEN ?? "" });

/** Answers each new message in a webhook. Never throws. Returns how many replies were sent. */
export async function handleWhatsAppWebhook(payload: unknown, config: Config = whatsappConfig()): Promise<number> {
  if (!config.accessToken) { console.error("whatsapp: WHATSAPP_ACCESS_TOKEN is not set"); return 0; }
  let sent = 0;
  for (const message of parseWebhook(payload, config.phoneNumberId)) {
    try {
      if (!(await claimMessage(message.id))) { console.log(JSON.stringify({ evt: "whatsapp.duplicate" })); continue; }
      const started = Date.now();
      const urgent = message.kind === "text" && isUrgent(message.text);
      if (!urgent && !perSender.check(message.sender).allowed) { console.log(JSON.stringify({ evt: "whatsapp.rate_limited" })); continue; }

      let body = unsupportedReply;
      let mode = "unsupported";
      if (message.kind === "text") {
        const turns = recent.get(message.sender);
        const history = turns && Date.now() - turns.at < memoryFor ? turns.messages : [];
        const answer = await askAyan([...history, { role: "user", content: message.text }]);
        body = composeReply(answer);
        mode = answer.mode;
        if (recent.size > 2000) recent.clear();
        recent.set(message.sender, { at: Date.now(), messages: [...history, { role: "user" as const, content: message.text }, { role: "assistant" as const, content: answer.reply.slice(0, 1000) }].slice(-keepMessages) });
      }
      const result = await sendWhatsAppTextMessage({ to: message.replyTo, text: body, phoneNumberId: config.phoneNumberId || message.phoneNumberId, accessToken: config.accessToken });
      if (result.ok) sent++;
      console.log(JSON.stringify({ evt: "whatsapp.reply", mode, ok: result.ok, status: result.status, latencyMs: Date.now() - started }));
    } catch (error) {
      console.error("whatsapp message failed:", error instanceof Error ? error.message : error);
    }
  }
  return sent;
}

