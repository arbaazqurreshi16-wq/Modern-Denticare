import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { getServerClient } from "@/lib/supabase/server";
import type { ChatMessage } from "./types";

export interface Session { client: SupabaseClient; user: User }

/** The signed-in visitor, or null. Never throws. */
export async function getSession(): Promise<Session | null> {
  try {
    const client = await getServerClient();
    if (!client) return null;
    const { data } = await client.auth.getUser();
    return data.user ? { client, user: data.user } : null;
  } catch {
    return null;
  }
}

export async function saveExchange({ client, user }: Session, question: string, answer: string) {
  try {
    const { error } = await client.from("chat_messages").insert([
      { user_id: user.id, role: "user", content: question.slice(0, 4000) },
      { user_id: user.id, role: "assistant", content: answer.slice(0, 4000) },
    ]);
    if (error) console.error("saveExchange:", error.message);
  } catch (error) {
    console.error("saveExchange:", error instanceof Error ? error.message : error);
  }
}

export async function loadHistory({ client, user }: Session, limit = 30): Promise<ChatMessage[]> {
  try {
    const { data } = await client.from("chat_messages").select("role,content").eq("user_id", user.id).order("id", { ascending: false }).limit(limit);
    return ((data ?? []) as ChatMessage[]).reverse();
  } catch {
    return [];
  }
}

export async function clearHistory({ client, user }: Session) {
  try {
    const { error } = await client.from("chat_messages").delete().eq("user_id", user.id);
    return !error;
  } catch {
    return false;
  }
}
