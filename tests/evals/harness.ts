/**
 * Shared setup for AYAN evals. The real route handlers run; only the paid model and the
 * signed-in session are faked, and any real network call fails the test.
 */
import { vi } from "vitest";
import type { Session } from "@/lib/ayan/memory";
import type { ChatMessage, ChatReply } from "@/lib/ayan/types";

type Block = { type: "text"; text: string } | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };
export interface ModelResponse { stop_reason: string; content: Block[] }

export const say = (text: string): ModelResponse => ({ stop_reason: "end_turn", content: [{ type: "text", text }] });
export const useTool = (name: string, input: Record<string, unknown> = {}): ModelResponse =>
  ({ stop_reason: "tool_use", content: [{ type: "tool_use", id: `tool_${name}`, name, input }] });

export interface Options {
  /** Turns the AI path on, answered by the fake model. Off means keyword replies. */
  ai?: boolean;
  /** Pretend this visitor is signed in. */
  userId?: string;
  /** Pretend Supabase is set up. `rpc` records database calls and returns no error unless given one. */
  db?: { error?: { message: string; code?: string }; throws?: boolean };
}

let nextIp = 0;
const freshIp = () => `10.1.${Math.floor(++nextIp / 250)}.${nextIp % 250}`;

/** Loads a fresh copy of the app, so rate limit counters never leak between tests. */
export async function loadAyan({ ai = false, userId, db }: Options = {}) {
  vi.resetModules();
  vi.stubEnv("ANTHROPIC_API_KEY", ai ? "test-key-not-real" : "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
  const network = vi.fn(() => Promise.reject(new Error("Evals must not use the network")));
  vi.stubGlobal("fetch", network);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);

  const model = vi.fn<(request: Record<string, unknown>) => Promise<ModelResponse>>();
  model.mockResolvedValue(say("Fake model reply."));
  vi.doMock("@anthropic-ai/sdk", () => ({ default: class { messages = { create: model }; } }));

  const saveExchange = vi.fn(async () => undefined);
  const session = userId ? ({ user: { id: userId }, client: {} } as unknown as Session) : null;
  vi.doMock("@/lib/ayan/memory", () => ({ getSession: async () => session, saveExchange }));

  const rpc = vi.fn((fn: string, args: Record<string, unknown>) => {
    void args;
    const result = () => (db?.throws ? Promise.reject(new Error("down")) : Promise.resolve({ data: null, error: fn === "create_booking" ? (db?.error ?? null) : null }));
    return { abortSignal: result, then: (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => result().then(ok, no) };
  });
  if (db) vi.doMock("@/lib/supabase/server", () => ({ getServerClient: async () => ({ rpc }), getPublicClient: () => ({ rpc }) }));

  const chat = await import("@/app/api/chat/route");
  const bookings = await import("@/app/api/bookings/route");
  const feedback = await import("@/app/api/chat/feedback/route");

  const request = (path: string, body: string, headers: Record<string, string>) =>
    new Request(`http://localhost${path}`, { method: "POST", headers: { host: "localhost", "x-real-ip": freshIp(), ...headers }, body });

  const send = (messages: ChatMessage[] | unknown, headers: Record<string, string> = {}) =>
    chat.POST(request("/api/chat", JSON.stringify({ messages }), headers));

  return {
    model,
    network,
    rpc,
    book: (body: unknown, headers: Record<string, string> = {}) => bookings.POST(request("/api/bookings", typeof body === "string" ? body : JSON.stringify(body), headers)),
    saveExchange,
    send,
    sendRaw: (body: string, headers: Record<string, string> = {}) => chat.POST(request("/api/chat", body, headers)),
    ask: (content: string, headers?: Record<string, string>) => send([{ role: "user", content }], headers),
    reply: async (content: string) => (await (await send([{ role: "user", content }])).json()) as ChatReply,
    rate: (headers: Record<string, string> = {}) =>
      feedback.POST(request("/api/chat/feedback", JSON.stringify({ id: "123e4567-e89b-42d3-a456-426614174000", value: "up" }), headers)),
  };
}

export function restoreAyan() {
  vi.doUnmock("@anthropic-ai/sdk");
  vi.doUnmock("@/lib/ayan/memory");
  vi.doUnmock("@/lib/supabase/server");
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
}
