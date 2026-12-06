import { safeEqual, verifyWhatsAppSignature } from "@/lib/whatsapp/client";
import { handleWhatsAppWebhook } from "@/lib/whatsapp/handler";

export const dynamic = "force-dynamic";
// Ayan can take a while: the AI call allows 20 seconds, with one retry.
export const maxDuration = 60;

const maxBody = 512 * 1024;

/** Meta checks the address once, when the webhook is set up. */
export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN ?? "";
  const challenge = params.get("hub.challenge");
  if (token && challenge !== null && params.get("hub.mode") === "subscribe" && safeEqual(params.get("hub.verify_token") ?? "", token)) {
    return new Response(challenge, { status: 200, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(request: Request) {
  const secret = process.env.WHATSAPP_APP_SECRET ?? "";
  if (!secret) return Response.json({ ok: false, error: "not configured" }, { status: 503 });

  const raw = await request.text();
  if (raw.length > maxBody) return Response.json({ ok: false }, { status: 413 });
  // Anyone can post to this address. Only Meta can sign the body with the app secret.
  if (!verifyWhatsAppSignature(raw, request.headers.get("x-hub-signature-256"), secret)) return Response.json({ ok: false }, { status: 403 });

  try {
    await handleWhatsAppWebhook(JSON.parse(raw));
  } catch (error) {
    // Meta retries any answer that is not 200 for days, so even a failure answers 200.
    console.error("whatsapp webhook error:", error instanceof Error ? error.message : error);
  }
  return Response.json({ ok: true });
}
