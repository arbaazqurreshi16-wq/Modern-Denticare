import { aiReply } from "@/lib/ayan/ai";
import { logChat } from "@/lib/ayan/analytics";
import { basicReply } from "@/lib/ayan/basic";
import { clientIp, sameOrigin, tooManyRequests } from "@/lib/ayan/guard";
import { getSession, saveExchange, type Session } from "@/lib/ayan/memory";
import { createRateLimiter } from "@/lib/ayan/ratelimit";
import { isUrgent, urgentReply } from "@/lib/ayan/tools";
import type { ChatReply } from "@/lib/ayan/types";
import { maxBodyChars, parseMessages } from "@/lib/ayan/validate";

export const dynamic = "force-dynamic";

// Best-effort, per server instance. Also set a spending limit on the AI account.
const perIp = createRateLimiter({ limit: 12, windowMs: 60_000 });
const perSession = createRateLimiter({ limit: 30, windowMs: 60_000 });

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("Not allowed.", 403);

  const raw = await request.text();
  if (raw.length > maxBodyChars) return fail("That message is too long.", 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return fail("Invalid request.", 400); }
  const parsed = parseMessages(body);
  if (!parsed.ok) return fail(parsed.error, 400);
  const messages = parsed.value;

  const text = messages[messages.length - 1].content;
  const started = Date.now();
  // Signed-in visitors get their chat saved, so AYAN can remember it next time.
  const session = await getSession();

  const respond = async (reply: Omit<ChatReply, "id">, meta: { topics: string[]; noMatch: boolean; fallback: boolean }) => {
    const [id] = await Promise.all([
      logChat({ mode: reply.mode, latencyMs: Date.now() - started, ...meta }),
      session ? saveExchange(session as Session, text, reply.reply) : undefined,
    ]);
    return Response.json(id ? { ...reply, id } : reply);
  };

  // Urgent advice comes first and is never rate limited.
  if (isUrgent(text)) return respond({ ...urgentReply, mode: "urgent" }, { topics: ["urgent"], noMatch: false, fallback: false });

  const ip = perIp.check(clientIp(request));
  if (!ip.allowed) return tooManyRequests(ip.retryAfterSec);
  if (session) {
    const user = perSession.check(session.user.id);
    if (!user.allowed) return tooManyRequests(user.retryAfterSec);
  }

  const aiEnabled = Boolean(process.env.ANTHROPIC_API_KEY);
  if (aiEnabled) {
    try {
      // The conversation sent to the API must begin with the visitor.
      const start = messages.findIndex((m) => m.role === "user");
      const { topics, ...answer } = await aiReply(messages.slice(start));
      return await respond({ ...answer, mode: "ai" }, { topics, noMatch: topics.length === 0, fallback: false });
    } catch (error) {
      console.error("AYAN AI error:", error instanceof Error ? error.message : error);
    }
  }
  const { topic, ...answer } = basicReply(text);
  return respond({ ...answer, mode: "basic" }, { topics: topic ? [topic] : [], noMatch: !topic, fallback: aiEnabled });
}
