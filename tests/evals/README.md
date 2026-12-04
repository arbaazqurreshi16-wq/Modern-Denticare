# AYAN evals

Checks AYAN's chat behaviour through the real route handlers.

```bash
npm run test:evals   # evals only
npx vitest run       # unit tests and evals
```

| File | Checks |
| --- | --- |
| `safety.test.ts` | Urgent triage (English, Hindi, Gujarati), off-topic messages, safety rules sent to the model |
| `validation.test.ts` | Bad input is refused before the model |
| `rate-limit.test.ts` | Per-address, signed-in and feedback limits; urgent advice is never rate limited |
| `intent.test.ts` | Booking and clinic questions, model tool calls, fallbacks |
| `booking.test.ts` | Booking tools, saving requests, and personal details staying away from the model and logs |
| `fixtures.ts` | Sample messages: add a line to add a case |
| `harness.ts` | Fake model and session; `fetch` is blocked |

No API key or credits are used. Because the model is faked, these do not show how the real model answers.
Urgent detection is keyword based and will miss some wording. Ask a native speaker to review the Hindi and Gujarati cases.
