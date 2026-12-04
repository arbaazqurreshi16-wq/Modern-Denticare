/** Rejects requests that come from another website. */
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return !origin || URL.parse(origin)?.host === host;
}

/** Best-effort visitor address. Hosting platforms set these headers; they are not proof of identity. */
export function clientIp(request: Request) {
  const h = request.headers;
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}

export const tooManyRequests = (retryAfterSec: number, message = "You’re quick! Please wait a moment, or call the clinic.") =>
  Response.json({ error: message, code: "rate_limited", retryAfter: retryAfterSec }, { status: 429, headers: { "Retry-After": String(retryAfterSec) } });
