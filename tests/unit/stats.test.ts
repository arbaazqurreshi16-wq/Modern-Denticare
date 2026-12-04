import { describe, expect, it, vi } from "vitest";
import {
  collectPages, costAssumptions, formatCount, formatEstimatedTokens, formatEstimatedUsd, formatMs, formatShare, formatTopic,
  noData, percentile, summarise, type AnalyticsRow,
} from "@/lib/ayan/stats";

const row = (over: AnalyticsRow = {}): AnalyticsRow => ({ mode: "ai", latency_ms: 100, topics: [], no_match: false, fallback: false, feedback: null, ...over });

describe("percentile", () => {
  it("uses the nearest rank and does not reorder the input", () => {
    const values = Array.from({ length: 100 }, (_, i) => 100 - i);
    expect(percentile(values, 95)).toBe(95);
    expect(values[0]).toBe(100);
  });
  it("handles small and empty lists", () => {
    expect(percentile([40], 95)).toBe(40);
    expect(percentile([10, 20, 30], 95)).toBe(30);
    expect(percentile([], 95)).toBeNull();
  });
});

describe("summarise", () => {
  it("reports nothing as null rather than zero", () => {
    expect(summarise([])).toEqual({
      events: 0, latency: { samples: 0, averageMs: null, p95Ms: null }, modes: null, noMatch: null, fallback: null, feedback: null, topics: [], estimate: null,
    });
  });

  it("copes with missing columns", () => {
    const s = summarise([{ id: "a" }, { id: "b" }]);
    expect(s.events).toBe(2);
    expect(s.latency.averageMs).toBeNull();
    expect([s.modes, s.noMatch, s.fallback, s.feedback, s.estimate]).toEqual([null, null, null, null, null]);
  });

  it("skips null and invalid values", () => {
    const s = summarise([
      row({ latency_ms: 100 }), row({ latency_ms: 300 }), row({ latency_ms: null }), row({ latency_ms: -5 }),
      row({ latency_ms: "900" }), row({ latency_ms: Number.NaN, mode: "other", no_match: null, topics: null }),
    ]);
    expect(s.latency).toEqual({ samples: 2, averageMs: 200, p95Ms: 300 });
    expect(s.modes).toEqual({ ai: 5, basic: 0, urgent: 0 });
    expect(s.noMatch).toEqual({ count: 0, of: 5 });
  });

  it("counts a zero latency as data", () => {
    expect(summarise([row({ latency_ms: 0 })]).latency.averageMs).toBe(0);
  });

  it("counts modes, rates and ratings", () => {
    const s = summarise([
      row({ feedback: 1 }), row({ mode: "basic", fallback: true, no_match: true, feedback: -1 }), row({ mode: "urgent", feedback: 1 }), row({ feedback: 7 }),
    ]);
    expect(s.modes).toEqual({ ai: 2, basic: 1, urgent: 1 });
    expect(s.noMatch).toEqual({ count: 1, of: 4 });
    expect(s.fallback).toEqual({ count: 1, of: 4 });
    expect(s.feedback).toEqual({ up: 2, down: 1 });
  });

  it("ranks topics, counting each once per answer, and limits the list", () => {
    const rows = [row({ topics: ["booking", "booking"] }), row({ topics: ["pricing", "booking"] }), row({ topics: ["dentures", "", 4] })];
    expect(summarise(rows).topics).toEqual([{ topic: "booking", count: 2 }, { topic: "dentures", count: 1 }, { topic: "pricing", count: 1 }]);
    expect(summarise(rows, 1).topics).toHaveLength(1);
  });

  it("estimates tokens and cost from AI answers only", () => {
    const rows = [...Array.from({ length: 1000 }, () => row()), row({ mode: "basic" }), row({ mode: "urgent" })];
    const { estimate } = summarise(rows);
    expect(estimate).toMatchObject({ aiAnswers: 1000, inputTokens: 1000 * costAssumptions.inputTokensPerAnswer, outputTokens: 1000 * costAssumptions.outputTokensPerAnswer });
    expect(estimate!.costUsd).toBeCloseTo(0.35, 6);
  });

  it("estimates zero when there are events but no AI answers", () => {
    expect(summarise([row({ mode: "basic" })]).estimate).toMatchObject({ aiAnswers: 0, costUsd: 0 });
  });
});

describe("formatting", () => {
  it("shows No data for missing figures", () => {
    for (const text of [formatCount(null), formatCount(undefined), formatMs(null), formatMs(Number.NaN), formatShare(null), formatShare({ count: 0, of: 0 }), formatEstimatedUsd(null), formatEstimatedTokens(undefined)]) {
      expect(text).toBe(noData);
    }
  });
  it("keeps real zeros", () => {
    expect(formatCount(0)).toBe("0");
    expect(formatMs(0)).toBe("0 ms");
    expect(formatShare({ count: 0, of: 4 })).toBe("0% (0 of 4)");
  });
  it("formats times", () => {
    expect(formatMs(849.6)).toBe("850 ms");
    expect(formatMs(999.7)).toBe("1.0 s");
    expect(formatMs(12_340)).toBe("12.3 s");
  });
  it("marks estimates as approximate", () => {
    expect(formatEstimatedUsd(0.35)).toBe("approx. US$0.3500");
    expect(formatEstimatedUsd(12.5)).toBe("approx. US$12.50");
    expect(formatEstimatedUsd(0)).toBe("approx. US$0.00");
    expect(formatEstimatedUsd(0.00001)).toBe("under US$0.0001");
    expect(formatEstimatedTokens(2500)).toBe("approx. 2,500");
  });
  it("names topics", () => {
    expect(formatTopic("root-canal-treatment")).toMatch(/root canal/i);
    expect(formatTopic("clinic-info")).toBe("Clinic information");
    expect(formatTopic("faq0")).toBe("FAQ 1");
    expect(formatTopic("something-new")).toBe("something-new");
  });
});

describe("collectPages", () => {
  const source = (size: number, serverCap = 1000, total: number | null = size) =>
    vi.fn(async (from: number, to: number) => ({ rows: Array.from({ length: Math.max(0, Math.min(to + 1, size, from + serverCap) - from) }, (_, i) => ({ n: from + i })), total }));

  it("reads every page", async () => {
    const fetchPage = source(2500);
    expect((await collectPages(fetchPage)).rows).toHaveLength(2500);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });
  it("copes with a server that returns smaller pages", async () => {
    const { rows } = await collectPages(source(1200, 500));
    expect(rows).toHaveLength(1200);
    expect(rows.at(-1)).toEqual({ n: 1199 });
  });
  it("stops at the maximum but keeps the true total", async () => {
    const result = await collectPages(source(25_000), { max: 3000 });
    expect(result.rows).toHaveLength(3000);
    expect(result.total).toBe(25_000);
  });
  it("stops on an empty table or a missing total", async () => {
    expect(await collectPages(source(0))).toEqual({ rows: [], total: 0 });
    expect((await collectPages(source(1500, 1000, null))).rows).toHaveLength(1500);
  });
  it("passes errors on", async () => {
    await expect(collectPages(async () => { throw new Error("denied"); })).rejects.toThrow("denied");
  });
});
