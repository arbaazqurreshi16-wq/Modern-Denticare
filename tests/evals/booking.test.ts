import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadAyan, restoreAyan, say, useTool, type Options } from "./harness";

// Wednesday 2030-01-09, 10:00 at the clinic.
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2030-01-09T04:30:00Z")); });
afterEach(restoreAyan);

const good = { name: "Asha Testpatient", phone: "98254 75586", branch: "rajpardi", service: "dentures", date: "2030-01-10", slot: "morning", notes: "secret-note", consent: true };
const logs = () => [...vi.mocked(console.log).mock.calls, ...vi.mocked(console.error).mock.calls].flat().map(String).join("\n");
const events = (evt: string) => vi.mocked(console.log).mock.calls.map((c) => String(c[0])).filter((l) => l.includes(`"${evt}"`)).map((l) => JSON.parse(l));
/** The result sent back after the nth tool round. The history array is shared between calls, so index into it. */
const toolResult = (ayan: Awaited<ReturnType<typeof loadAyan>>, round: number) => JSON.stringify((ayan.model.mock.calls[0][0].messages as unknown[])[round * 2]);
const start = (options: Options = {}) => loadAyan({ db: {}, ...options });

describe("eval: booking tool calls", () => {
  it("checks hours, then the choice, then shows a pre-filled card", async () => {
    const ayan = await start({ ai: true });
    ayan.model
      .mockResolvedValueOnce(useTool("get_clinic_hours", { date: "2030-01-10" }))
      .mockResolvedValueOnce(useTool("check_booking_request", { slug: "dentures", date: "2030-01-10", slot: "morning" }))
      .mockResolvedValueOnce(useTool("prepare_booking", { slug: "dentures", date: "2030-01-10", slot: "morning" }))
      .mockResolvedValueOnce(say("Please fill in the card."));
    const data = await ayan.reply("book dentures tomorrow morning");
    expect(data.booking).toEqual({ service: "dentures", date: "2030-01-10", slot: "morning" });
    expect(toolResult(ayan, 1)).toContain("availableSlots");
    expect(toolResult(ayan, 2)).toContain('\\"ok\\":true');
    expect(events("ayan.tool").map((e) => e.name)).toEqual(["get_clinic_hours", "check_booking_request", "prepare_booking"]);
    expect(ayan.rpc).not.toHaveBeenCalledWith("create_booking", expect.anything());
  });

  it("tells the model why a choice fails and leaves it off the card", async () => {
    const ayan = await start({ ai: true });
    ayan.model.mockResolvedValueOnce(useTool("prepare_booking", { date: "2030-01-13" })).mockResolvedValueOnce(say("We are closed then."));
    expect((await ayan.reply("book Sunday")).booking).toEqual({});
    expect(toolResult(ayan, 1)).toContain("closed on Sunday");
  });

  it("refuses personal details passed to a tool", async () => {
    const ayan = await start({ ai: true });
    ayan.model.mockResolvedValueOnce(useTool("prepare_booking", { name: "Asha Testpatient", phone: "9825475586" })).mockResolvedValueOnce(say("Please use the card."));
    expect((await ayan.reply("book me")).booking).toBeUndefined();
    expect(toolResult(ayan, 1)).toContain("Invalid input");
    expect(logs()).not.toMatch(/Testpatient|9825475586/);
  });

  it("gives the model no way to create a booking", async () => {
    const ayan = await start({ ai: true });
    ayan.model.mockResolvedValueOnce(useTool("create_booking_request", good)).mockResolvedValueOnce(say("I cannot do that."));
    await ayan.reply("just book it");
    const offered = (ayan.model.mock.calls[0][0].tools as { name: string }[]).map((t) => t.name);
    expect(offered).not.toContain("create_booking_request");
    expect(toolResult(ayan, 1)).toContain("Unknown tool");
    expect(ayan.rpc).not.toHaveBeenCalledWith("create_booking", expect.anything());
  });

  it("still shows the card without AI", async () => {
    const ayan = await start();
    const data = await ayan.reply("I want to book a root canal");
    expect(data.booking).toEqual({ service: "root-canal-treatment" });
    expect(data.reply).toMatch(/only when the clinic confirms/i);
  });

  it("shows the card after an AI failure", async () => {
    const ayan = await start({ ai: true });
    ayan.model.mockRejectedValue(new Error("overloaded"));
    expect((await ayan.reply("I want to book a visit")).booking).toEqual({});
  });

  it("never shows the card for an emergency", async () => {
    const ayan = await start();
    const data = await ayan.reply("book me, my face is swollen");
    expect(data.mode).toBe("urgent");
    expect(data.booking).toBeUndefined();
  });
});

describe("eval: saving a booking request", () => {
  it("saves a valid request with a cleaned phone number", async () => {
    const ayan = await start({ ai: true });
    const res = await ayan.book(good);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true });
    expect(ayan.rpc).toHaveBeenCalledWith("create_booking", {
      p_name: "Asha Testpatient", p_phone: "9825475586", p_branch: "rajpardi", p_service: "dentures", p_date: "2030-01-10", p_slot: "morning", p_notes: "secret-note", p_consent: true,
    });
    expect(ayan.model).not.toHaveBeenCalled();
    expect(events("ayan.booking")).toEqual([{ evt: "ayan.booking", outcome: "created" }]);
    expect(logs()).not.toMatch(/Testpatient|98254|secret-note/);
  });

  it.each([
    ["bad phone", { phone: "12" }], ["past date", { date: "2030-01-01" }], ["Sunday", { date: "2030-01-13" }], ["no consent", { consent: false }], ["extra field", { status: "confirmed" }],
  ])("rejects %s without touching the database", async (_name, change) => {
    const ayan = await start();
    const res = await ayan.book({ ...good, ...change });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBeTruthy();
    expect(ayan.rpc).not.toHaveBeenCalled();
    expect(logs()).not.toMatch(/Testpatient|secret-note/);
  });

  it.each([["broken JSON", "{oops", 400], ["oversized body", "x".repeat(3001), 413]])("rejects %s", async (_name, body, status) => {
    const ayan = await start();
    expect((await ayan.book(body)).status).toBe(status);
  });

  it("rejects another website", async () => {
    const ayan = await start();
    expect((await ayan.book(good, { origin: "https://evil.example" })).status).toBe(403);
    expect(ayan.rpc).not.toHaveBeenCalled();
  });

  it("saves nothing for spam", async () => {
    const ayan = await start();
    expect((await ayan.book({ ...good, website: "http://spam" })).status).toBe(201);
    expect(ayan.rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["the database is full of requests", { error: { message: "booking_busy" } }, 429, "busy"],
    ["the database refuses the slot", { error: { message: "booking_slot" } }, 400, "invalid"],
    ["the table is missing", { error: { message: "function public.create_booking does not exist", code: "PGRST202" } }, 503, "unavailable"],
    ["the database is unreachable", { throws: true }, 503, "unavailable"],
  ])("gives a friendly message when %s", async (_name, db, status, code) => {
    const ayan = await start({ db });
    const res = await ayan.book(good);
    expect(res.status).toBe(status);
    const body = await res.json();
    expect(body.code).toBe(code);
    expect(body.error).not.toMatch(/booking_|function|does not exist/);
    expect(events("ayan.booking")).toEqual([{ evt: "ayan.booking", outcome: code }]);
  });

  it("offers WhatsApp or a call when Supabase is not set up", async () => {
    const ayan = await loadAyan();
    const res = await ayan.book(good);
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/WhatsApp or call/);
  });

  it("limits repeated tries from one address", async () => {
    const ayan = await start();
    const headers = { "x-real-ip": "203.0.113.50" };
    for (let i = 0; i < 10; i++) expect((await ayan.book(good, headers)).status).toBe(201);
    expect((await ayan.book(good, headers)).status).toBe(429);
    expect(ayan.rpc).toHaveBeenCalledTimes(10);
  });
});
