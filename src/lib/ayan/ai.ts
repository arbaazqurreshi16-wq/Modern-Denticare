import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { assistant, clinic } from "@/data/clinic";
import { displayPhone } from "@/lib/links";
import { runTool, toolDefinitions } from "./tools";
import type { ChatLink, ChatMessage } from "./types";

const system = `You are ${assistant.name}, the cheerful website helper for ${clinic.name}, a dental clinic. You are an AI, not a dentist or a person.

Style: warm, calm and playful, in short plain sentences, under 90 words. An occasional emoji is fine. Plain text only, no Markdown. Reply in the visitor's language (English, Gujarati or Hindi).

Facts: use the tools for anything about the clinic or its treatments. For specific questions, call search_clinic_knowledge first with a short English query (translate if needed), and answer only from what it returns. If the conversation shows earlier messages, use them for context (the visitor may be returning). If the tools do not cover it, say you do not know and suggest calling ${displayPhone}. Never invent prices, offers, reviews, equipment or appointment availability.

Safety: do not diagnose, prescribe or give medicine doses. For pain, symptoms or personal medical questions, give only the general information from the tools and advise seeing the dentist. For heavy bleeding, trouble breathing or swallowing, spreading swelling or serious injury, tell them to go to a hospital or call 108 at once.

Booking: use prepare_booking. You cannot book, change or confirm appointments. Do not ask for names, phone numbers or medical records.

Stay on dental care and this clinic. Politely steer other topics back.`;

export async function aiReply(messages: ChatMessage[]): Promise<{ reply: string; links: ChatLink[]; topics: string[] }> {
  const client = new Anthropic({ timeout: 20_000, maxRetries: 1 });
  const model = process.env.AYAN_MODEL || "claude-haiku-5-5";
  const history: Anthropic.MessageParam[] = messages.map(({ role, content }) => ({ role, content }));
  const links: ChatLink[] = [];
  const topics = new Set<string>();

  // A few rounds at most, so one question can never loop and run up cost.
  for (let round = 0; round < 4; round++) {
    const response = await client.messages.create({ model, max_tokens: 600, system, tools: toolDefinitions, messages: history });

    if (response.stop_reason !== "tool_use") {
      const reply = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
      if (!reply) throw new Error(`Empty reply (${response.stop_reason})`);
      return { reply, links: [...new Map(links.map((l) => [l.href, l])).values()].slice(0, 3), topics: [...topics] };
    }

    history.push({ role: "assistant", content: response.content });
    history.push({
      role: "user",
      content: response.content.flatMap((block): Anthropic.ToolResultBlockParam[] => {
        if (block.type !== "tool_use") return [];
        const output = runTool(block.name, block.input as Record<string, unknown>);
        links.push(...output.links);
        output.topics?.forEach((t) => topics.add(t));
        return [{ type: "tool_result", tool_use_id: block.id, content: JSON.stringify(output.data) }];
      }),
    });
  }
  throw new Error("Too many tool rounds");
}
