import { createBookingRequest, unavailable } from "@/lib/ayan/booking-create";
import { logEvent, parseSubmission } from "@/lib/ayan/booking-tools";
import { clientIp, sameOrigin, tooManyRequests } from "@/lib/ayan/guard";
import { createRateLimiter } from "@/lib/ayan/ratelimit";
import { getServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const perIp = createRateLimiter({ limit: 10, windowMs: 10 * 60_000 });
const fail = (error: string, status: number, extra: object = {}) => Response.json({ error, ...extra }, { status });

/** Saves an appointment request sent from the booking card. It never confirms an appointment. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("Not allowed.", 403);
  const verdict = perIp.check(clientIp(request));
  if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSec, "Too many tries. Please wait a few minutes, or call the clinic.");

  const raw = await request.text();
  if (raw.length > 3000) return fail("Those details are too long.", 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return fail("Invalid request.", 400); }

  const parsed = parseSubmission(body);
  if (!parsed.ok) {
    logEvent("ayan.booking", { outcome: "invalid", fields: Object.keys(parsed.fields) });
    return fail(parsed.error, 400, { fields: parsed.fields });
  }
  // Automated spam fills the hidden field. Answer as if it worked and save nothing.
  if (parsed.spam) {
    logEvent("ayan.booking", { outcome: "spam" });
    return Response.json({ ok: true }, { status: 201 });
  }

  const client = await getServerClient().catch(() => null);
  const result = client ? await createBookingRequest(client, parsed.values) : unavailable;
  logEvent("ayan.booking", { outcome: result.ok ? "created" : result.code });
  if (result.ok) return Response.json({ ok: true }, { status: 201 });
  return fail(result.message, { invalid: 400, busy: 429, unavailable: 503 }[result.code], { code: result.code });
}
