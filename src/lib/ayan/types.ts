export interface ChatMessage { role: "user" | "assistant"; content: string }
export interface ChatLink { label: string; href: string }
/** Non-personal choices used to pre-fill the booking card. */
export interface BookingDraft { service?: string; date?: string; slot?: string }
export interface ChatReply {
  reply: string; links: ChatLink[]; mode: "ai" | "basic" | "urgent";
  /** Analytics row id, present only when telemetry was stored. Lets the UI send thumbs up/down. */
  id?: string;
  /** Present when the chat should show the booking card. */
  booking?: BookingDraft;
}

export const limits = { messages: 12, chars: 500 };
