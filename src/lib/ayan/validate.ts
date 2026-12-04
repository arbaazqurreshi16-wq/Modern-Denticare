import { limits, type ChatMessage } from "./types";

/** Largest request body we will even parse. */
export const maxBodyChars = 20_000;
/** Longest assistant message accepted back as conversation history. */
export const maxAssistantChars = 2000;

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const clean = (text: string) => text.replace(/\u0000/g, "");

/** Validates the `{ messages: [...] }` payload sent by the chat widget. */
export function parseMessages(body: unknown): Parsed<ChatMessage[]> {
  const list = body && typeof body === "object" ? (body as { messages?: unknown }).messages : undefined;
  if (!Array.isArray(list)) return { ok: false, error: "Invalid request." };
  if (list.length === 0) return { ok: false, error: "Please type a message." };
  if (list.length > limits.messages) return { ok: false, error: "That conversation is too long. Please start a new chat." };

  const messages: ChatMessage[] = [];
  for (const [i, m] of list.entries()) {
    if (!m || typeof m !== "object") return { ok: false, error: "Invalid request." };
    const { role, content } = m as Record<string, unknown>;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return { ok: false, error: "Invalid request." };
    const text = clean(content);
    if (!text.trim()) return { ok: false, error: "Please type a message." };
    if (text.length > (role === "user" ? limits.chars : maxAssistantChars)) return { ok: false, error: `Please keep messages under ${limits.chars} characters.` };
    if (i === list.length - 1 && role !== "user") return { ok: false, error: "Invalid request." };
    messages.push({ role, content: text });
  }
  return { ok: true, value: messages };
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && uuid.test(value);

/** Validates a thumbs up/down payload: `{ id, value: "up" | "down" }`. */
export function parseFeedback(body: unknown): Parsed<{ id: string; value: 1 | -1 }> {
  const { id, value } = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (!isUuid(id) || (value !== "up" && value !== "down")) return { ok: false, error: "Invalid request." };
  return { ok: true, value: { id, value: value === "up" ? 1 : -1 } };
}
