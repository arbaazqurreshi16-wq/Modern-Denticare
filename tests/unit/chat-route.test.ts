import { beforeEach, describe, expect, it, vi } from "vitest";

// Integration test of the real route handler. No Supabase and no AI key, so it uses the keyword
// fallback and never touches the network (and spends no API credits).
vi.stubEnv("ANTHROPIC_API_KEY", "");
vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");

const { POST } = await import("@/app/api/chat/route");
const { POST: feedback } = await import("@/app/api/chat/feedback/route");

let n = 0;
const post = (body: unknown, headers: Record<string, string> = {}, raw?: string) =>
  POST(new Request("http://localhost/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", host: "localhost", "x-real-ip": headers["x-real-ip"] ?? `10.0.0.${++n}`, ...headers },
    body: raw ?? JSON.stringify(body),
  }));
const ask = (content: string, headers?: Record<string, string>) => post({ messages: [{ role: "user", content }] }, headers);

describe("POST /api/chat", () => {
  beforeEach(() => { vi.spyOn(console, "log").mockImplementation(() => undefined); });

  it("answers from clinic content without an AI key", async () => {
    const res = await ask("tell me about root canal");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.mode).toBe("basic");
    expect(data.reply).toMatch(/root canal/i);
    expect(data.id).toBeUndefined(); // no analytics row without Supabase
  });

  it("returns urgent advice for emergencies", async () => {
    const data = await (await ask("my face is swelling and I can't breathe")).json();
    expect(data.mode).toBe("urgent");
  });

  it("logs structured telemetry without the message text", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await ask("root canal please secret-phrase-123");
    const line = log.mock.calls.map((c) => String(c[0])).find((l) => l.includes("ayan.chat"));
    expect(line).toBeDefined();
    const event = JSON.parse(line!);
    expect(event).toMatchObject({ evt: "ayan.chat", mode: "basic", noMatch: false, fallback: false, topics: ["root-canal-treatment"] });
    expect(typeof event.latencyMs).toBe("number");
    expect(line).not.toContain("secret-phrase-123");
  });

  it("flags questions with no clinic match", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await ask("who won the cricket match");
    const event = JSON.parse(String(log.mock.calls.map((c) => c[0]).find((l) => String(l).includes("ayan.chat"))));
    expect(event.noMatch).toBe(true);
  });

  it.each([
    ["malformed JSON", undefined, "{not json"],
    ["empty body", {}, undefined],
    ["empty message", { messages: [{ role: "user", content: "  " }] }, undefined],
    ["message too long", { messages: [{ role: "user", content: "a".repeat(501) }] }, undefined],
  ])("returns 400 for %s", async (_n, body, raw) => {
    const res = await post(body, {}, raw);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBeTruthy();
  });

  it("returns 413 for an oversized body", async () => {
    expect((await post(null, {}, "x".repeat(20_001))).status).toBe(413);
  });

  it("returns 403 for another website's origin", async () => {
    expect((await ask("hi", { origin: "https://evil.example" })).status).toBe(403);
  });

  it("returns 429 JSON with Retry-After after too many requests from one IP", async () => {
    const headers = { "x-real-ip": "203.0.113.9" };
    const statuses: number[] = [];
    for (let i = 0; i < 13; i++) statuses.push((await ask("hello", headers)).status);
    expect(statuses.slice(0, 12).every((s) => s === 200)).toBe(true);
    const blocked = await ask("hello", headers);
    expect(statuses[12]).toBe(429);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toMatch(/^\d+$/);
    expect(await blocked.json()).toMatchObject({ code: "rate_limited", error: expect.any(String), retryAfter: expect.any(Number) });
  });

  it("never rate limits urgent advice", async () => {
    const headers = { "x-real-ip": "203.0.113.10" };
    for (let i = 0; i < 15; i++) await ask("hello", headers);
    expect((await ask("heavy bleeding that won't stop", headers)).status).toBe(200);
  });
});

describe("POST /api/chat/feedback", () => {
  const send = (body: unknown, ip: string) =>
    feedback(new Request("http://localhost/api/chat/feedback", { method: "POST", headers: { host: "localhost", "x-real-ip": ip }, body: JSON.stringify(body) }));

  it("validates the payload", async () => {
    expect((await send({ id: "bad", value: "up" }, "198.51.100.1")).status).toBe(400);
  });
  it("accepts valid feedback and skips storage quietly without Supabase", async () => {
    const res = await send({ id: "123e4567-e89b-42d3-a456-426614174000", value: "up" }, "198.51.100.2");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: false });
  });
});
