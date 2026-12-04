import { afterEach, describe, expect, it, vi } from "vitest";
import { intents } from "./fixtures";
import { loadAyan, restoreAyan, say, useTool } from "./harness";

afterEach(restoreAyan);

/** The last structured log line the chat route wrote. */
const telemetry = () => {
  const lines = vi.mocked(console.log).mock.calls.map((c) => String(c[0]));
  return JSON.parse(lines.filter((l) => l.includes("ayan.chat")).at(-1)!);
};

describe("eval: booking and clinic intents without AI", () => {
  it.each(intents)("'$message' is handled as $topic", async ({ message, topic, link }) => {
    const ayan = await loadAyan();
    const data = await ayan.reply(message);
    expect(telemetry().topics).toEqual([topic]);
    if (link) expect(data.links.some((l) => l.href.startsWith(link))).toBe(true);
  });

  it("never claims a booking is made", async () => {
    const ayan = await loadAyan();
    const { reply } = await ayan.reply("book me tomorrow morning");
    expect(reply).toMatch(/booked only when the clinic confirms/i);
    expect(reply).not.toMatch(/(i have|i’ve|i've) booked|(is now|has been) (booked|confirmed)/i);
  });
});

describe("eval: AI tool handling with a scripted model", () => {
  it("turns a booking tool call into a preselected form link", async () => {
    const ayan = await loadAyan({ ai: true });
    ayan.model.mockResolvedValueOnce(useTool("prepare_booking", { slug: "dentures" })).mockResolvedValueOnce(say("Here is the form."));
    const data = await ayan.reply("I need dentures, can I come in?");
    expect(data).toMatchObject({ mode: "ai", reply: "Here is the form." });
    expect(data.links[0].href).toBe("/book?service=dentures");
    expect(telemetry().topics).toEqual(["booking"]);
    expect(JSON.stringify(ayan.model.mock.calls[1][0].messages)).toContain("Nothing is booked until the clinic confirms");
    expect(ayan.network).not.toHaveBeenCalled();
  });

  it("gives the model clinic facts from the website content", async () => {
    const ayan = await loadAyan({ ai: true });
    ayan.model.mockResolvedValueOnce(useTool("get_clinic_info")).mockResolvedValueOnce(say("We are closed on Sunday."));
    await ayan.reply("are you open on Sunday?");
    expect(JSON.stringify(ayan.model.mock.calls[1][0].messages)).toContain("Sunday: closed");
  });

  it("returns nothing for a tool or treatment the model invents", async () => {
    const ayan = await loadAyan({ ai: true });
    ayan.model
      .mockResolvedValueOnce(useTool("delete_records"))
      .mockResolvedValueOnce(useTool("get_treatment", { slug: "magic" }))
      .mockResolvedValueOnce(say("I do not know that one."));
    const data = await ayan.reply("do the magic thing");
    expect(data.links).toEqual([]);
    expect(JSON.stringify(ayan.model.mock.calls[2][0].messages)).toContain("Unknown treatment");
  });

  it("stops after 4 tool rounds and falls back", async () => {
    const ayan = await loadAyan({ ai: true });
    ayan.model.mockResolvedValue(useTool("list_treatments"));
    const data = await ayan.reply("what treatments do you offer");
    expect(ayan.model).toHaveBeenCalledTimes(4);
    expect(data.mode).toBe("basic");
    expect(telemetry().fallback).toBe(true);
  });

  it.each([
    ["the service fails", () => Promise.reject(new Error("overloaded"))],
    ["the reply is empty", () => Promise.resolve(say("  "))],
  ])("falls back to a keyword reply when %s", async (_name, outcome) => {
    const ayan = await loadAyan({ ai: true });
    ayan.model.mockImplementation(outcome);
    const data = await ayan.reply("I want to book a visit");
    expect(data.mode).toBe("basic");
    expect(data.links[0].href).toBe("/book");
  });

  it("saves the exchange only for a signed-in visitor", async () => {
    const guest = await loadAyan();
    await guest.reply("hello");
    expect(guest.saveExchange).not.toHaveBeenCalled();
    const member = await loadAyan({ userId: "user-2" });
    await member.reply("hello");
    expect(member.saveExchange).toHaveBeenCalledTimes(1);
  });
});
