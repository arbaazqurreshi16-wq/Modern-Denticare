import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The real route and handler. The AI and the Graph API are faked, so nothing touches the network or spends credits.
vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "verify-me");
vi.stubEnv("WHATSAPP_APP_SECRET", "app-secret");
vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "access-token");
vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "106540352242922");
vi.stubEnv("ANTHROPIC_API_KEY", "test-key");

vi.mock("@/lib/ayan/ai", () => ({ aiReply: vi.fn() }));
const { aiReply } = await import("@/lib/ayan/ai");
const { GET, POST } = await import("@/app/api/whatsapp/webhook/route");
const { formatForWhatsApp, truncateCleanly, verifyWhatsAppSignature, sendWhatsAppTextMessage } = await import("@/lib/whatsapp/client");
const { parseWebhook, claimMessage } = await import("@/lib/whatsapp/handler");

const ai = vi.mocked(aiReply);
const phoneNumberId = "106540352242922";
const sign = (body: string, secret = "app-secret") => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

let n = 0;
const message = (over: Record<string, unknown> = {}) => ({ from: `9190000${String(++n).padStart(5, "0")}`, id: `wamid.TEST${n}ABCDEFGH`, timestamp: "1749416383", type: "text", text: { body: "What are your timings?" }, ...over });
const webhook = (...messages: unknown[]) => ({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { display_phone_number: "919825475586", phone_number_id: phoneNumberId }, messages } }] }] });
const post = (payload: unknown, headers: Record<string, string> = {}) => {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload);
  return POST(new Request("http://localhost/api/whatsapp/webhook", { method: "POST", headers: { "content-type": "application/json", "x-hub-signature-256": sign(body), ...headers }, body }));
};

let sent: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];
let graph = () => Response.json({ messages: [{ id: "wamid.OUT" }] });
beforeEach(() => {
  sent = [];
  graph = () => Response.json({ messages: [{ id: "wamid.OUT" }] });
  ai.mockReset();
  ai.mockResolvedValue({ reply: "We open at **9:30 am**.", links: [{ label: "Request an appointment", href: "/book" }], topics: ["clinic-info"] });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    sent.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    return graph();
  }));
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("GET verification", () => {
  const get = (query: string) => GET(new Request(`http://localhost/api/whatsapp/webhook?${query}`));
  it("returns the raw challenge for the right token", async () => {
    const res = get("hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=1158201444");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("1158201444");
  });
  it.each([
    ["wrong token", "hub.mode=subscribe&hub.verify_token=nope&hub.challenge=1"],
    ["no token", "hub.mode=subscribe&hub.challenge=1"],
    ["wrong mode", "hub.mode=unsubscribe&hub.verify_token=verify-me&hub.challenge=1"],
    ["no challenge", "hub.mode=subscribe&hub.verify_token=verify-me"],
    ["empty token", "hub.mode=subscribe&hub.verify_token=&hub.challenge=1"],
  ])("refuses %s", (_, query) => expect(get(query).status).toBe(403));
  it("refuses everything when no token is configured", () => {
    vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "");
    expect(get("hub.mode=subscribe&hub.verify_token=&hub.challenge=1").status).toBe(403);
    vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "verify-me");
  });
});

describe("signature check", () => {
  const body = '{"a":"ગુજરાતી ✓"}';
  it("accepts the right signature", () => expect(verifyWhatsAppSignature(body, sign(body), "app-secret")).toBe(true));
  it("accepts upper-case hex", () => expect(verifyWhatsAppSignature(body, `sha256=${sign(body).slice(7).toUpperCase()}`, "app-secret")).toBe(true));
  it.each([
    ["a changed body", () => verifyWhatsAppSignature(body + " ", sign(body), "app-secret")],
    ["another secret", () => verifyWhatsAppSignature(body, sign(body, "other"), "app-secret")],
    ["no header", () => verifyWhatsAppSignature(body, null, "app-secret")],
    ["no secret", () => verifyWhatsAppSignature(body, sign(body, ""), "")],
    ["no prefix", () => verifyWhatsAppSignature(body, sign(body).slice(7), "app-secret")],
    ["sha1 prefix", () => verifyWhatsAppSignature(body, sign(body).replace("sha256", "sha1"), "app-secret")],
    ["a short value", () => verifyWhatsAppSignature(body, "sha256=abcd", "app-secret")],
    ["non-hex", () => verifyWhatsAppSignature(body, `sha256=${"z".repeat(64)}`, "app-secret")],
  ])("rejects %s", (_, check) => expect(check()).toBe(false));
});

describe("formatting for WhatsApp", () => {
  it("turns bold and italic into WhatsApp style", () => {
    expect(formatForWhatsApp("We open at **9:30 am** and *never* on Sunday. __Call__ us.")).toBe("We open at *9:30 am* and _never_ on Sunday. *Call* us.");
  });
  it("turns headers and bullets into WhatsApp text", () => {
    expect(formatForWhatsApp("## Timings\n* Monday\n+ Tuesday\n- Wednesday\n\n---\nDone")).toBe("*Timings*\n- Monday\n- Tuesday\n- Wednesday\n\nDone");
  });
  it("flattens tables", () => {
    expect(formatForWhatsApp("| Day | Time |\n|---|:---:|\n| Mon | 9:30 am |")).toBe("Day – Time\nMon – 9:30 am");
  });
  it("keeps Google Maps links tappable as plain addresses", () => {
    const maps = "https://www.google.com/maps/dir/?api=1&destination=Modern%20Denticare%2C%20Rajpardi&destination_place_id=ChIJu54R";
    expect(formatForWhatsApp(`[Directions](${maps})`)).toBe(`Directions: ${maps}`);
    expect(formatForWhatsApp(`Find us: ${maps}`)).toContain(maps);
    expect(formatForWhatsApp(`[${maps}](${maps})`)).toBe(maps);
  });
  it("leaves code and unrelated text alone, and strips HTML", () => {
    expect(formatForWhatsApp("Use `**x**` or\n```\n# not a header\n```\n<b>ok</b>")).toBe("Use `**x**` or\n```\n# not a header\n```\nok");
    expect(formatForWhatsApp("નમસ્તે 😊 2 * 3 = 6")).toBe("નમસ્તે 😊 2 * 3 = 6");
  });
  it("shortens long text at a clean place, never past 4000", () => {
    const long = `${"Brush gently. ".repeat(400)}https://example.com/${"a".repeat(50)}`;
    const cut = truncateCleanly(long);
    expect(cut.length).toBeLessThanOrEqual(4000);
    expect(cut.endsWith("Brush gently.…")).toBe(true);
    expect(truncateCleanly("short")).toBe("short");
    expect(truncateCleanly("😊".repeat(3000)).length).toBeLessThanOrEqual(4000);
    expect(/[\uD800-\uDBFF]…$/.test(truncateCleanly("😊".repeat(3000)))).toBe(false);
  });
});

describe("sending", () => {
  it("calls the Graph API with the documented body", async () => {
    const result = await sendWhatsAppTextMessage({ to: "+91 98765-43210", text: "Hello", phoneNumberId, accessToken: "tok" });
    expect(result).toMatchObject({ ok: true, messageId: "wamid.OUT" });
    expect(sent[0].url).toBe(`https://graph.facebook.com/v27.0/${phoneNumberId}/messages`);
    expect(sent[0].headers.authorization).toBe("Bearer tok");
    expect(sent[0].body).toEqual({ messaging_product: "whatsapp", recipient_type: "individual", to: "919876543210", type: "text", text: { preview_url: true, body: "Hello" } });
  });
  it("sends to a business-scoped user ID with `recipient`", async () => {
    await sendWhatsAppTextMessage({ to: "IN.13491208655302741918", text: "Hello", phoneNumberId, accessToken: "tok" });
    expect(sent[0].body).toMatchObject({ recipient: "IN.13491208655302741918" });
    expect(sent[0].body).not.toHaveProperty("to");
  });
  it("cuts the text to 4000 characters", async () => {
    await sendWhatsAppTextMessage({ to: "919876543210", text: "word ".repeat(2000), phoneNumberId, accessToken: "tok" });
    expect(((sent[0].body.text as { body: string }).body).length).toBeLessThanOrEqual(4000);
  });
  it("reports failure without throwing or logging the token", async () => {
    graph = () => Response.json({ error: { code: 190, type: "OAuthException" } }, { status: 401 });
    expect(await sendWhatsAppTextMessage({ to: "919876543210", text: "Hi", phoneNumberId, accessToken: "tok" })).toMatchObject({ ok: false, status: 401 });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline tok"); }));
    expect(await sendWhatsAppTextMessage({ to: "919876543210", text: "Hi", phoneNumberId, accessToken: "tok" })).toMatchObject({ ok: false });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("tok");
  });
  it("refuses empty or malformed input", async () => {
    for (const bad of [{ to: "", text: "Hi" }, { to: "919876543210", text: "  " }, { to: "919876543210", text: "Hi", phoneNumberId: "abc" }])
      expect((await sendWhatsAppTextMessage({ phoneNumberId, accessToken: "tok", ...bad })).ok).toBe(false);
    expect(sent).toHaveLength(0);
  });
});

describe("reading webhooks", () => {
  it("reads text, button and list replies", () => {
    const parsed = parseWebhook(webhook(
      message(),
      message({ type: "interactive", text: undefined, interactive: { type: "button_reply", button_reply: { id: "b1", title: "Book a visit" } } }),
      message({ type: "interactive", text: undefined, interactive: { type: "list_reply", list_reply: { id: "l1", title: "Root canal" } } }),
      message({ type: "button", text: undefined, button: { text: "Timings", payload: "p" } }),
    ));
    expect(parsed.map((m) => m.text)).toEqual(["What are your timings?", "Book a visit", "Root canal", "Timings"]);
  });
  it("marks media for a polite fallback and ignores status updates, reactions and empty text", () => {
    const media = parseWebhook(webhook(message({ type: "image", text: undefined, image: { id: "x" } })));
    expect(media).toMatchObject([{ kind: "unsupported" }]);
    const status = { object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: phoneNumberId }, statuses: [{ id: "wamid.X", status: "read" }] } }] }] };
    expect(parseWebhook(status)).toEqual([]);
    expect(parseWebhook(webhook(message({ type: "reaction", text: undefined }), message({ text: { body: "   " } })))).toEqual([]);
  });
  it("replies to a business-scoped user ID when there is no phone number", () => {
    const parsed = parseWebhook(webhook(message({ from: undefined, from_user_id: "IN.13491208655302741918" })));
    expect(parsed[0].replyTo).toBe("IN.13491208655302741918");
  });
  it("survives junk and messages for another number", () => {
    for (const junk of [null, 5, "x", [], {}, { object: "page" }, { object: "whatsapp_business_account", entry: "x" }, { object: "whatsapp_business_account", entry: [null, { changes: [1, { field: "messages", value: { messages: [null, 3, {}] } }] }] }])
      expect(parseWebhook(junk)).toEqual([]);
    expect(parseWebhook(webhook(message()), "999")).toEqual([]);
    expect(parseWebhook(webhook(message({ id: "not-a-wamid" })))).toEqual([]);
  });
});

describe("POST /api/whatsapp/webhook", () => {
  it("sends the patient's text to Ayan with the WhatsApp hint, and sends Ayan's reply back", async () => {
    const m = message({ text: { body: "When are you open?" } });
    const res = await post(webhook(m));
    expect(await res.json()).toEqual({ ok: true });
    expect(ai).toHaveBeenCalledTimes(1);
    expect(ai).toHaveBeenCalledWith([{ role: "user", content: "When are you open?" }], { channel: "whatsapp" });
    expect(JSON.stringify(ai.mock.calls)).not.toContain(String(m.from)); // the phone number never reaches the AI
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toContain(`/${phoneNumberId}/messages`);
    expect(sent[0].body).toMatchObject({ to: m.from, type: "text" });
    const text = (sent[0].body.text as { body: string }).body;
    expect(text).toContain("We open at *9:30 am*.");
    expect(text).toContain("Request an appointment: https://moderndenticare.in/book");
    expect(text).toMatch(/Directions on Google Maps: https:\/\/www\.google\.com\/maps\/dir\//);
  });
  it("answers an interactive reply", async () => {
    await post(webhook(message({ type: "interactive", text: undefined, interactive: { button_reply: { id: "1", title: "Book a visit" } } })));
    expect(ai.mock.calls[0][0]).toEqual([{ role: "user", content: "Book a visit" }]);
  });
  it("gives urgent advice without asking the AI", async () => {
    await post(webhook(message({ text: { body: "mera khoon bahut nikal raha hai" } })));
    expect(ai).not.toHaveBeenCalled();
    expect((sent[0].body.text as { body: string }).body).toMatch(/urgent/i);
    expect((sent[0].body.text as { body: string }).body).toContain("108");
  });
  it("falls back to keyword answers when the AI fails", async () => {
    ai.mockRejectedValueOnce(new Error("down"));
    await post(webhook(message({ text: { body: "tell me about root canal" } })));
    expect((sent[0].body.text as { body: string }).body).toMatch(/root canal/i);
  });
  it("replies politely to media, once, without the AI", async () => {
    await post(webhook(message({ type: "audio", text: undefined, audio: { id: "a" } })));
    expect(ai).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);
    expect((sent[0].body.text as { body: string }).body).toMatch(/text messages only/);
  });
  it("sends nothing for status updates", async () => {
    await post({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: phoneNumberId }, statuses: [{ id: "wamid.X", status: "delivered" }] } }] }] });
    expect(sent).toHaveLength(0);
  });
  it("answers a repeated message id only once (Meta retries)", async () => {
    const m = message();
    for (let i = 0; i < 3; i++) expect((await post(webhook(m))).status).toBe(200);
    expect(ai).toHaveBeenCalledTimes(1);
    expect(sent).toHaveLength(1);
    expect(await claimMessage(String(m.id))).toBe(false);
    expect(await claimMessage("wamid.BRANDNEW12345")).toBe(true);
  });
  it("remembers the last turns for the same person", async () => {
    const from = "919000099999";
    await post(webhook(message({ from, text: { body: "Is the clinic open Sunday?" } })));
    await post(webhook(message({ from, text: { body: "and Monday?" } })));
    expect(ai.mock.calls[1][0].map((x) => x.content)).toEqual(["Is the clinic open Sunday?", "We open at **9:30 am**.", "and Monday?"]);
  });
  it("limits one sender to 10 a minute, but never blocks urgent messages", async () => {
    const from = "919000088888";
    for (let i = 0; i < 12; i++) await post(webhook(message({ from, text: { body: `hello ${i}` } })));
    expect(sent).toHaveLength(10);
    await post(webhook(message({ from, text: { body: "I cannot breathe" } })));
    expect(sent).toHaveLength(11);
  });
  it("still answers 200 when sending fails or the AI throws", async () => {
    graph = () => Response.json({ error: { code: 131047 } }, { status: 400 });
    expect((await post(webhook(message()))).status).toBe(200);
    ai.mockRejectedValue(new Error("x"));
    expect((await post(webhook(message()))).status).toBe(200);
  });
  it("answers 200 to a signed body that is not JSON", async () => expect(await (await post("not json")).json()).toEqual({ ok: true }));
  it("refuses unsigned, wrongly signed and tampered posts, and does nothing", async () => {
    const body = JSON.stringify(webhook(message()));
    for (const headers of [{ "x-hub-signature-256": "" }, { "x-hub-signature-256": sign(body, "other") }, { "x-hub-signature-256": sign(body + " ") }]) {
      expect((await POST(new Request("http://localhost/api/whatsapp/webhook", { method: "POST", headers, body }))).status).toBe(403);
    }
    expect(ai).not.toHaveBeenCalled();
    expect(sent).toHaveLength(0);
  });
  it("is off until the app secret is set", async () => {
    vi.stubEnv("WHATSAPP_APP_SECRET", "");
    expect((await post(webhook(message()))).status).toBe(503);
    vi.stubEnv("WHATSAPP_APP_SECRET", "app-secret");
  });
  it("does not log message text or phone numbers", async () => {
    const m = message({ text: { body: "secret-words-777" } });
    await post(webhook(m));
    const logs = JSON.stringify([...vi.mocked(console.log).mock.calls, ...vi.mocked(console.error).mock.calls]);
    expect(logs).not.toContain("secret-words-777");
    expect(logs).not.toContain(String(m.from));
  });
});

describe("database rules", () => {
  const schema = readFileSync("supabase/schema.sql", "utf8");
  it("keeps only hashed ids, behind a function with no table access", () => {
    expect(schema).toMatch(/create table if not exists public\.whatsapp_seen_messages \(\s*id text primary key check \(id ~ '\^\[0-9a-f\]\{64\}\$'\)/);
    expect(schema).toContain("alter table public.whatsapp_seen_messages enable row level security;");
    expect(schema).toContain("revoke all on public.whatsapp_seen_messages from anon, authenticated;");
    expect(schema).not.toMatch(/create policy[^;]*on public\.whatsapp_seen_messages/);
    expect(schema).toContain("grant execute on function public.claim_whatsapp_message(text) to anon, authenticated;");
    expect(schema).toMatch(/claim_whatsapp_message\(p_hash text\)[\s\S]*security definer set search_path = ''/);
  });
});
