/**
 * WhatsApp Cloud API helpers: webhook signature check, sending text, and Markdown to WhatsApp formatting.
 * Pure of app state. Never logs message text, phone numbers or tokens.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const maxMessageChars = 4000;
const graphVersion = () => process.env.WHATSAPP_GRAPH_VERSION || "v27.0";

/* ---------- Signature ---------- */

/** Checks `X-Hub-Signature-256` ("sha256=<hex>") against the raw request body. Constant time. */
export function verifyWhatsAppSignature(rawBody: string, signatureHeader: string | null, appSecret: string): boolean {
  if (!appSecret || !signatureHeader) return false;
  const match = /^sha256=([0-9a-fA-F]{64})$/.exec(signatureHeader.trim());
  if (!match) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  return timingSafeEqual(expected, Buffer.from(match[1], "hex"));
}

/** Equality that does not leak how many characters matched. */
export function safeEqual(a: string, b: string) {
  const [x, y] = [createHmac("sha256", "k").update(a).digest(), createHmac("sha256", "k").update(b).digest()];
  return timingSafeEqual(x, y);
}

/* ---------- Formatting ---------- */

const hold = (n: number) => `${n}`;

/**
 * Turns the Markdown an AI model may write into WhatsApp formatting.
 * WhatsApp: *bold*, _italic_, ~strike~, ```code```. It has no headers, tables or [links](url);
 * addresses stay as plain URLs, which WhatsApp makes tappable (Google Maps included).
 */
export function formatForWhatsApp(markdown: string): string {
  const kept: string[] = [];
  let t = markdown.replace(/[]/g, "").replace(/\r\n?/g, "\n");
  // Code is left exactly as written.
  t = t.replace(/```[\s\S]*?```|`[^`\n]+`/g, (m) => { kept.push(m); return hold(kept.length - 1); });
  t = t.replace(/<\/?[a-z][^>]*>/gi, "");

  t = t
    .split("\n")
    .flatMap((line) => {
      if (/^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$/.test(line) && line.includes("|")) return []; // table separator row
      if (/^\s*\|.*\|\s*$/.test(line)) return [line.split("|").map((c) => c.trim()).filter(Boolean).join(" – ")]; // table row
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) return []; // horizontal rule
      const header = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
      if (header) return [`**${header[1].replace(/\*\*/g, "")}**`];
      return [line.replace(/^(\s*)[*+]\s+/, "$1- ")];
    })
    .join("\n");

  t = t.replace(/!?\[([^\]]*)\]\(\s*(\S+?)\s*\)/g, (_, label: string, url: string) => (!label.trim() || label.trim() === url ? url : `${label.trim()}: ${url}`));
  t = t.replace(/(?<![*\w])\*(?![\s*])([^*\n]+?)(?<!\s)\*(?![*\w])/g, "_$1_"); // Markdown italic first, so it is not read as bold
  t = t.replace(/\*\*\s*([^*\n]+?)\s*\*\*/g, "*$1*").replace(/__\s*([^_\n]+?)\s*__/g, "*$1*");
  t = t.replace(/~~\s*([^~\n]+?)\s*~~/g, "~$1~");

  t = t.replace(/(\d+)/g, (_, i: string) => kept[Number(i)] ?? "");
  return t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Shortens to `max` characters at a paragraph, line, sentence or word end, never in the middle of a word or web address. */
export function truncateCleanly(text: string, max = maxMessageChars): string {
  if (text.length <= max) return text;
  let cut = text.slice(0, max - 1);
  if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1); // do not split an emoji
  const floor = Math.floor(max * 0.5);
  const ends = [cut.lastIndexOf("\n\n"), cut.lastIndexOf("\n"), Math.max(...[...cut.matchAll(/[.!?।]\s/g)].map((m) => m.index + 1), -1), cut.lastIndexOf(" ")];
  const at = ends.find((i) => i >= floor);
  return `${(at === undefined ? cut : cut.slice(0, at)).trimEnd()}…`;
}

/* ---------- Sending ---------- */

export interface SendResult { ok: boolean; status: number; messageId?: string }

/** A business-scoped user ID looks like "IN.13491208655302741918". People who use a username may have no phone number. */
export const isBsuid = (id: string) => /^[A-Z]{2}\.[A-Za-z0-9]{6,64}$/.test(id);

/**
 * Sends one text message. `to` is a phone number (digits, with country code) or a business-scoped user ID.
 * Never throws: a failure comes back as `ok: false`.
 */
export async function sendWhatsAppTextMessage({ to, text, phoneNumberId, accessToken }: { to: string; text: string; phoneNumberId: string; accessToken: string }): Promise<SendResult> {
  const target = isBsuid(to) ? { recipient: to } : { to: to.replace(/\D/g, "") };
  const body = truncateCleanly(text.trim());
  if (!/^\d{5,20}$/.test(phoneNumberId) || !accessToken || !body || !("recipient" in target ? target.recipient : target.to)) return { ok: false, status: 0 };
  try {
    const response = await fetch(`https://graph.facebook.com/${graphVersion()}/${phoneNumberId}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...target, type: "text", text: { preview_url: true, body } }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await response.json().catch(() => ({}))) as { messages?: { id?: string }[]; error?: { code?: number; type?: string } };
    if (!response.ok) console.error("whatsapp send failed:", response.status, data.error?.code ?? "", data.error?.type ?? "");
    return { ok: response.ok, status: response.status, messageId: data.messages?.[0]?.id };
  } catch (error) {
    console.error("whatsapp send failed:", error instanceof Error ? error.name : "unknown");
    return { ok: false, status: 0 };
  }
}
