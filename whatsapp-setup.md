# WhatsApp replies from AYAN

Built 6 Dec 2026 on local branch `whatsapp-ayan` (on top of `clinic-billing`), delivered as a zip. Check GitHub before assuming it is there.

## How it works
- Meta calls `POST /api/whatsapp/webhook`. The body signature (`X-Hub-Signature-256`) is checked first; unsigned or wrongly signed posts get 403 and nothing runs.
- Urgent wording gets the fixed urgent advice, with no AI. Otherwise AYAN answers (same tools and knowledge as the website chat), falling back to keyword answers if the AI is off or fails.
- Replies are plain WhatsApp text. Directions (Google Maps) and the booking-page link are added under the reply as plain links.
- AYAN cannot book. The booking link opens the website booking form; the clinic confirms by phone.
- The sender's phone number is never sent to the AI, logged or stored. The last 6 messages are kept in server memory for 30 minutes only.
- Only a hash of each message id is stored (`whatsapp_seen_messages`, via `claim_whatsapp_message`, purged after 7 days) so Meta's retries never get a second reply.
- Limit: 10 messages a minute per sender (urgent messages are never limited).

## Setup
1. Run the whole of `supabase/schema.sql` again.
2. Set in the hosting dashboard: `WHATSAPP_VERIFY_TOKEN` (any long random string), `WHATSAPP_APP_SECRET`, `WHATSAPP_ACCESS_TOKEN` (permanent system-user token), `WHATSAPP_PHONE_NUMBER_ID`, plus `ANTHROPIC_API_KEY`. Redeploy.
3. In Meta's app dashboard: WhatsApp > Configuration > Callback URL `https://<site>/api/whatsapp/webhook`, the same verify token, then subscribe to the `messages` field.
4. Send a test message from another phone. Do not use real patients' messages for testing.

## Known limits
- Rate limit and recent-turns memory are per server instance.
- If a reply fails to send, the message is not retried (the id is already claimed).
- The Graph API version is `v27.0` (set `WHATSAPP_GRAPH_VERSION` to change it).
- Only text, button and list replies are read. Voice notes, photos and files get a polite "text only" reply.
