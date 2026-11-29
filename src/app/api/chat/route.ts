import { aiReply } from "@/lib/ayan/ai";
import { basicReply } from "@/lib/ayan/basic";
import { isUrgent, urgentReply } from "@/lib/ayan/tools";
import { limits, type ChatMessage, type ChatReply } from "@/lib/ayan/types";

// Best-effort limit per server instance. Set a spending limit on the API account too.
const hits = new Map<string, number[]>();
function tooMany(key: string) {
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > 12;
}

function parse(body: unknown): ChatMessage[] | null {
  const list = (body as { messages?: unknown })?.messages;
  if (!Array.isArray(list) || !list.length || list.length > limits.messages) return null;
  const valid = list.every((m, i) =>
    m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" &&
    m.content.trim() && m.content.length <= (m.role === "user" ? limits.chars : 2000) &&
    (i < list.length - 1 || m.role === "user"));
  return valid ? list.map(({ role, content }) => ({ role, content })) : null;
}

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origin && URL.parse(origin)?.host !== host) return fail("Not allowed.", 403);

  const raw = await request.text();
  if (raw.length > 20_000) return fail("Message too long.", 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return fail("Invalid request.", 400); }
  const messages = parse(body);
  if (!messages) return fail("Invalid request.", 400);

  const text = messages[messages.length - 1].content;
  // Urgent advice comes first and is never rate limited.
  if (isUrgent(text)) return Response.json({ ...urgentReply, mode: "urgent" } satisfies ChatReply);

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (tooMany(ip)) return fail("You’re quick! Please wait a minute, or call the clinic.", 429);

  if (process.env.ANTHROPIC_API_KEY) {
    try {
      // The conversation sent to the API must begin with the visitor.
      const start = messages.findIndex((m) => m.role === "user");
      return Response.json({ ...(await aiReply(messages.slice(start))), mode: "ai" } satisfies ChatReply);
    } catch (error) {
      console.error("AYAN AI error:", error instanceof Error ? error.message : error);
    }
  }
  return Response.json({ ...basicReply(text), mode: "basic" } satisfies ChatReply);
}
