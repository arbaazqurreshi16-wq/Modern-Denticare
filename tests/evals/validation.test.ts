import { afterEach, describe, expect, it } from "vitest";
import { limits } from "@/lib/ayan/types";
import { maxAssistantChars, maxBodyChars } from "@/lib/ayan/validate";
import { loadAyan, restoreAyan } from "./harness";

afterEach(restoreAyan);

const user = (content: string) => ({ role: "user" as const, content });

describe("eval: bad chat input never reaches the model", () => {
  it.each([
    ["no messages", []],
    ["blank message", [user("   ")]],
    ["message over the limit", [user("a".repeat(limits.chars + 1))]],
    ["too many messages", Array.from({ length: limits.messages + 1 }, () => user("hi"))],
    ["oversized assistant history", [{ role: "assistant", content: "a".repeat(maxAssistantChars + 1) }, user("hi")]],
    ["ends with the assistant", [user("hi"), { role: "assistant", content: "yes" }]],
    ["non-text content", [{ role: "user", content: { text: "hi" } }]],
  ])("%s", async (_name, messages) => {
    const ayan = await loadAyan({ ai: true });
    expect((await ayan.send(messages)).status).toBe(400);
    expect(ayan.model).not.toHaveBeenCalled();
  });

  it.each([
    ["broken JSON", "{oops", 400],
    ["oversized body", "x".repeat(maxBodyChars + 1), 413],
  ])("%s", async (_name, body, status) => {
    const ayan = await loadAyan({ ai: true });
    expect((await ayan.sendRaw(body)).status).toBe(status);
    expect(ayan.model).not.toHaveBeenCalled();
  });

  it("refuses another website, even for urgent wording", async () => {
    const ayan = await loadAyan({ ai: true });
    expect((await ayan.ask("heavy bleeding", { origin: "https://evil.example" })).status).toBe(403);
    expect(ayan.model).not.toHaveBeenCalled();
  });

  it("starts the model conversation with the visitor", async () => {
    const ayan = await loadAyan({ ai: true });
    await ayan.send([{ role: "assistant", content: "Hi, I am AYAN" }, user("hello")]);
    expect(ayan.model.mock.calls[0][0].messages).toEqual([user("hello")]);
  });
});
