export interface Verdict { allowed: boolean; remaining: number; retryAfterSec: number }

/**
 * Sliding-window limiter held in memory. It is per server instance, so treat it as a
 * best-effort guard (serverless instances do not share it). Only allowed hits are recorded,
 * so a blocked visitor is freed exactly `windowMs` after their oldest hit.
 */
export function createRateLimiter({ limit, windowMs, maxKeys = 5000, now = Date.now }: {
  limit: number; windowMs: number; maxKeys?: number; now?: () => number;
}) {
  const hits = new Map<string, number[]>();
  return {
    check(key: string): Verdict {
      const t = now();
      if (hits.size > maxKeys) hits.clear();
      const recent = (hits.get(key) ?? []).filter((h) => t - h < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return { allowed: false, remaining: 0, retryAfterSec: Math.max(1, Math.ceil((recent[0] + windowMs - t) / 1000)) };
      }
      recent.push(t);
      hits.set(key, recent);
      return { allowed: true, remaining: limit - recent.length, retryAfterSec: 0 };
    },
  };
}
