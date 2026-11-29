export interface ChatMessage { role: "user" | "assistant"; content: string }
export interface ChatLink { label: string; href: string }
export interface ChatReply { reply: string; links: ChatLink[]; mode: "ai" | "basic" | "urgent" }

export const limits = { messages: 12, chars: 500 };
