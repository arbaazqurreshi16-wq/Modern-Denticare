import { describe, expect, it } from "vitest";
import { createRateLimiter } from "@/lib/ayan/ratelimit";

describe("createRateLimiter", () => {
  it("allows up to the limit, then blocks with a retry time", () => {
    let t = 1_000_000;
    const limiter = createRateLimiter({ limit: 3, windowMs: 60_000, now: () => t });
    expect([1, 2, 3].map(() => limiter.check("a").allowed)).toEqual([true, true, true]);
    const blocked = limiter.check("a");
    expect(blocked).toMatchObject({ allowed: false, remaining: 0 });
    expect(blocked.retryAfterSec).toBe(60);
    t += 20_000;
    expect(limiter.check("a").retryAfterSec).toBe(40);
  });

  it("frees the visitor once the window has passed, and blocked hits do not extend it", () => {
    let t = 0;
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: () => t });
    expect(limiter.check("a").allowed).toBe(true);
    t = 500; expect(limiter.check("a").allowed).toBe(false);
    t = 999; expect(limiter.check("a").allowed).toBe(false);
    t = 1000; expect(limiter.check("a").allowed).toBe(true);
  });

  it("tracks visitors separately", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(limiter.check("a").allowed).toBe(true);
    expect(limiter.check("b").allowed).toBe(true);
    expect(limiter.check("a").allowed).toBe(false);
  });

  it("reports remaining hits", () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000 });
    expect(limiter.check("a").remaining).toBe(1);
    expect(limiter.check("a").remaining).toBe(0);
  });

  it("caps memory by clearing when too many keys", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 2 });
    ["a", "b", "c", "d"].forEach((k) => limiter.check(k));
    expect(limiter.check("a").allowed).toBe(true); // table was reset
  });
});
