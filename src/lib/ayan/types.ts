export interface ChatMessage { role: "user" | "assistant"; content: string }
export interface ChatLink { label: string; href: string }
export interface ChatReply {
  reply: string; links: ChatLink[]; mode: "ai" | "basic" | "urgent";
  /** Analytics row id, present only when telemetry was stored. Lets the UI send thumbs up/down. */
  id?: string;
}

export const limits = { messages: 12, chars: 500 };
