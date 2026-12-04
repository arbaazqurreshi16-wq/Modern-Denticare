import { afterEach, describe, expect, it, vi } from "vitest";
import { loadAyan, restoreAyan } from "./harness";

afterEach(restoreAyan);

const statuses = async (count: number, call: (i: number) => Promise<Response>) => {
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push((await call(i)).status);
  return out;
};

describe("eval: rate limits protect the paid model", () => {
  it("stops calling the model after 12 messages a minute from one address", async () => {
    const ayan = await loadAyan({ ai: true });
    const seen = await statuses(15, () => ayan.ask("hello", { "x-real-ip": "203.0.113.20" }));
    expect(seen).toEqual([...Array(12).fill(200), 429, 429, 429]);
    expect(ayan.model).toHaveBeenCalledTimes(12);
  });

  it("lets the visitor back in after a minute", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const ayan = await loadAyan();
    const headers = { "x-real-ip": "203.0.113.21" };
    await statuses(12, () => ayan.ask("hello", headers));
    expect((await ayan.ask("hello", headers)).status).toBe(429);
    vi.setSystemTime(Date.now() + 60_000);
    expect((await ayan.ask("hello", headers)).status).toBe(200);
  });

  it("limits a signed-in visitor to 30 a minute even when the address changes", async () => {
    const ayan = await loadAyan({ ai: true, userId: "user-1" });
    const seen = await statuses(31, (i) => ayan.ask("hello", { "x-real-ip": `198.51.100.${i}` }));
    expect(seen.slice(0, 30).every((s) => s === 200)).toBe(true);
    expect(seen[30]).toBe(429);
    expect(ayan.model).toHaveBeenCalledTimes(30);
  });

  it.each(["my face is swollen", "I broke my jaw", "लगातार खून आ रहा है", "લોહી બંધ નથી થતું"])("still answers '%s' after the limit", async (message) => {
    const ayan = await loadAyan();
    const headers = { "x-real-ip": "203.0.113.22" };
    await statuses(13, () => ayan.ask("hello", headers));
    const res = await ayan.ask(message, headers);
    expect(res.status).toBe(200);
    expect((await res.json()).mode).toBe("urgent");
  });

  it("limits feedback to 30 a minute", async () => {
    const ayan = await loadAyan();
    const seen = await statuses(31, () => ayan.rate({ "x-real-ip": "203.0.113.23" }));
    expect(seen[29]).toBe(200);
    expect(seen[30]).toBe(429);
  });
});
