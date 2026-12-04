import { saveFeedback } from "@/lib/ayan/analytics";
import { clientIp, sameOrigin, tooManyRequests } from "@/lib/ayan/guard";
import { createRateLimiter } from "@/lib/ayan/ratelimit";
import { parseFeedback } from "@/lib/ayan/validate";

export const dynamic = "force-dynamic";

const perIp = createRateLimiter({ limit: 30, windowMs: 60_000 });
const fail = (error: string, status: number) => Response.json({ error }, { status });

/** Thumbs up/down on an AYAN answer. Storage failures are not shown to visitors. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("Not allowed.", 403);
  const verdict = perIp.check(clientIp(request));
  if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSec, "Too many ratings. Please wait a moment.");

  const raw = await request.text();
  if (raw.length > 500) return fail("Invalid request.", 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return fail("Invalid request.", 400); }
  const parsed = parseFeedback(body);
  if (!parsed.ok) return fail(parsed.error, 400);

  return Response.json({ ok: await saveFeedback(parsed.value.id, parsed.value.value) });
}
