import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalisePhone, type BookingValues } from "@/lib/booking";
import { displayPhone } from "@/lib/links";

export type CreateResult =
  | { ok: true }
  | { ok: false; code: "invalid" | "busy" | "unavailable"; message: string };

const fallback = `Please send it on WhatsApp or call ${displayPhone}.`;
export const unavailable: CreateResult = { ok: false, code: "unavailable", message: `We could not save your request just now. ${fallback}` };

/** The `create_booking_request` tool: saves through the `create_booking` database function. Never throws. */
export async function createBookingRequest(client: SupabaseClient, values: BookingValues): Promise<CreateResult> {
  try {
    const { error } = await client
      .rpc("create_booking", {
        p_name: values.name, p_phone: normalisePhone(values.phone), p_branch: values.branch, p_service: values.service,
        p_date: values.date, p_slot: values.slot, p_notes: values.notes, p_consent: true,
      })
      .abortSignal(AbortSignal.timeout(8000));
    if (!error) return { ok: true };
    // The database raises short codes; its own wording is never shown to visitors.
    if (error.message.includes("booking_busy")) return { ok: false, code: "busy", message: `We cannot take more requests online right now. ${fallback}` };
    if (/booking_(date|slot|details|consent)/.test(error.message)) return { ok: false, code: "invalid", message: "That date or time is no longer available. Please choose another." };
    console.error("createBookingRequest:", error.code ?? "unknown");
    return unavailable;
  } catch {
    console.error("createBookingRequest: request failed");
    return unavailable;
  }
}
