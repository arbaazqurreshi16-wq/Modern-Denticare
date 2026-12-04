import { describe, expect, it } from "vitest";
import { limits } from "@/lib/ayan/types";
import { isUuid, parseFeedback, parseMessages } from "@/lib/ayan/validate";

const user = (content: string) => ({ role: "user", content });

describe("parseMessages", () => {
  it("accepts a normal conversation", () => {
    const r = parseMessages({ messages: [user("hi"), { role: "assistant", content: "Hello!" }, user("opening hours?")] });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toHaveLength(3);
  });

  it("strips unknown fields and null bytes", () => {
    const r = parseMessages({ messages: [{ role: "user", content: "hi\u0000 there", extra: "x" }] });
    expect(r).toEqual({ ok: true, value: [{ role: "user", content: "hi there" }] });
  });

  it.each([
    ["null body", null],
    ["a string body", "hello"],
    ["no messages key", {}],
    ["messages not an array", { messages: "hi" }],
    ["empty list", { messages: [] }],
    ["non-object item", { messages: ["hi"] }],
    ["null item", { messages: [null] }],
    ["unknown role", { messages: [{ role: "system", content: "hi" }] }],
    ["non-string content", { messages: [{ role: "user", content: 42 }] }],
    ["whitespace only", { messages: [user("   \n ")] }],
    ["conversation ending with the assistant", { messages: [user("hi"), { role: "assistant", content: "yo" }] }],
  ])("rejects %s", (_name, body) => {
    expect(parseMessages(body).ok).toBe(false);
  });

  it("enforces the visitor message length limit exactly", () => {
    expect(parseMessages({ messages: [user("a".repeat(limits.chars))] }).ok).toBe(true);
    const r = parseMessages({ messages: [user("a".repeat(limits.chars + 1))] });
    expect(r.ok).toBe(false);
  });

  it("enforces the message count limit", () => {
    const many = Array.from({ length: limits.messages + 1 }, (_, i) => (i % 2 === 0 ? user("q") : { role: "assistant", content: "a" }));
    expect(parseMessages({ messages: many.slice(0, limits.messages + 1) }).ok).toBe(false);
  });

  it("limits assistant history length", () => {
    expect(parseMessages({ messages: [{ role: "assistant", content: "a".repeat(2001) }, user("hi")] }).ok).toBe(false);
  });
});

describe("parseFeedback", () => {
  const id = "123e4567-e89b-42d3-a456-426614174000";
  it("accepts up and down", () => {
    expect(parseFeedback({ id, value: "up" })).toEqual({ ok: true, value: { id, value: 1 } });
    expect(parseFeedback({ id, value: "down" })).toEqual({ ok: true, value: { id, value: -1 } });
  });
  it.each([
    [{ id: "nope", value: "up" }],
    [{ id, value: "sideways" }],
    [{ id, value: 1 }],
    [{ value: "up" }],
    [null],
    ["x"],
  ])("rejects %j", (body) => {
    expect(parseFeedback(body).ok).toBe(false);
  });
});

describe("isUuid", () => {
  it("only accepts uuids", () => {
    expect(isUuid("123e4567-e89b-42d3-a456-426614174000")).toBe(true);
    expect(isUuid("123e4567")).toBe(false);
    expect(isUuid("'; drop table entries; --")).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
});
