import { describe, expect, it } from "vitest";
import { services } from "@/data/clinic";
import { searchKnowledge } from "@/lib/ayan/knowledge";

describe("searchKnowledge", () => {
  it("finds the root canal treatment for a root canal question", () => {
    const [first] = searchKnowledge("what happens during a root canal?");
    expect(first.id.startsWith("root-canal-treatment:")).toBe(true);
    expect(first.href).toBe("/services/root-canal-treatment");
  });

  it("finds opening hours and address", () => {
    const ids = searchKnowledge("what time are you open on Sunday and where is the address").map((c) => c.id);
    expect(ids).toContain("hours");
  });

  it("finds the dentist", () => {
    expect(searchKnowledge("which dentist qualifications").map((c) => c.id)).toContain("dentist");
  });

  it("matches simple plurals (stemming)", () => {
    const single = searchKnowledge("filling")[0]?.id.split(":")[0];
    const plural = searchKnowledge("fillings")[0]?.id.split(":")[0];
    expect(single).toBe("tooth-fillings");
    expect(plural).toBe(single);
  });

  it("is case-insensitive", () => {
    expect(searchKnowledge("DENTAL IMPLANTS").map((c) => c.id)).toEqual(searchKnowledge("dental implants").map((c) => c.id));
  });

  it("returns nothing for empty, stop-word-only, punctuation-only or unrelated queries", () => {
    expect(searchKnowledge("")).toEqual([]);
    expect(searchKnowledge("   ")).toEqual([]);
    expect(searchKnowledge("what is the")).toEqual([]);
    expect(searchKnowledge("?!...")).toEqual([]);
    expect(searchKnowledge("xyzzyqwerty bitcoin spaceship")).toEqual([]);
  });

  it("respects the limit and returns best matches first without duplicates", () => {
    const results = searchKnowledge("tooth", 3);
    expect(results.length).toBeLessThanOrEqual(3);
    expect(new Set(results.map((r) => r.id)).size).toBe(results.length);
    expect(searchKnowledge("tooth", 10).length).toBeGreaterThan(searchKnowledge("tooth", 2).length);
  });

  it("indexes every service so none is unreachable", () => {
    for (const s of services) {
      const hit = searchKnowledge(s.name, 8).some((c) => c.id.startsWith(`${s.slug}:`));
      expect(hit, s.name).toBe(true);
    }
  });

  it("does not crash on very long or odd input", () => {
    expect(() => searchKnowledge("a".repeat(50_000))).not.toThrow();
    expect(() => searchKnowledge("🦷 <script>alert(1)</script> ગુજરાતી हिन्दी")).not.toThrow();
  });
});
