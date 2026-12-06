# Modern Denticare website

Multi-page website for Modern Denticare, a dental clinic in Rajpardi, District Bharuch, Gujarat.

## Commands

- `npm install` then `npm run dev` (http://localhost:3000)
- `npm run lint`, `npm run typecheck`, `npm run build` must all pass before a change is done

## Tech stack

- Next.js 16 (App Router), React 19, TypeScript (strict)
- Tailwind CSS v4 (tokens in `@theme` in `src/app/globals.css`; there is no `tailwind.config`)
- lucide-react for icons

## Structure

- `src/data/clinic.ts`: single source of truth for clinic content
- `src/lib/`: phone, WhatsApp, map, opening-hours and booking validation helpers
- `src/components/`: shared UI
- `src/app/`: `/`, `/services`, `/services/[slug]`, `/about`, `/faqs`, `/contact`, `/book`, `/credits`

Server Components by default. Add `"use client"` only for state or browser APIs.

## AYAN chat helper

- UI `src/components/AyanChat.tsx`, endpoint `src/app/api/chat/route.ts`, logic `src/lib/ayan/`
- Uses the Claude API with tools that read only from `clinic.ts`. Without `ANTHROPIC_API_KEY`, or if the API fails, it falls back to keyword replies
- Keep the key server-side in environment variables. Never commit it or prefix it with `NEXT_PUBLIC_`
- Urgent wording (`src/lib/ayan/urgent.ts`: English, Hindi, Gujarati) is checked before any AI call. AYAN must not diagnose, give doses, confirm bookings or ask for personal details
- Persona text, tips and quiz are in `assistant` in `clinic.ts`
- The home page section `AyanPromo.tsx` opens the chat with `openAyan()` from `src/lib/ayan/open.ts`
- The clinic profile picture is `public/images/clinic-profile.jpg` (`photos.profile`), now a real photo of the treatment room (certificate on the wall blurred). Real clinic photos are `clinic-1` to `clinic-5` (private details such as number plates were blurred); service images remain illustrations

## Clinic details

| Item | Value |
| --- | --- |
| Name | Modern Denticare |
| Address | Rushi Nagar, Near MS Infotech, Rajpardi–Rajpipla Road, Rajpardi, District Bharuch 393145 |
| Dentist | Dr. Fahimuddin Qurreshi, BDS |
| Registration | Gujarat State Dental Council, B-985 |
| Languages | Gujarati, Hindi, English |
| Website | https://moderndenticare.in |
| Timings | Monday to Saturday, 9:30 AM to 5:30 PM; Sunday closed |
| Phone and WhatsApp | 9825475586 (country code 91) |

This table is a reference. The website reads only from `src/data/clinic.ts`.

### Config file shape

| Export | Holds |
| --- | --- |
| `clinic` | name, tagline, description, site URL |
| `contact` | phone, WhatsApp, country code, default message |
| `locations` | address, map query, weekly hours (24-hour `HH:MM`, `null` = closed) |
| `doctors` | name, role, qualifications, registration number, bio, languages |
| `services` | slug, summary, overview, who it helps, before, steps, duration, aftercare, warning signs, FAQs, picture, sources |
| `booking` | time-of-day slots and how far ahead patients can request |
| `categories` | treatment groups used on the home page |
| `hero`, `trustHighlights`, `trustReasons` | home page headline and trust statements |
| `faqs`, `testimonials`, `urgentAdvice` | page content |
| `photos` | local image path and alt text (`public/images/`) |
| `bannerMessages` | sliding messages under the header (`MovingBanner.tsx`; has a pause button, static when reduced motion is on) |
| `navLinks` | menu |

Rules: never hardcode a clinic fact in a component; build phone, WhatsApp and map links with `src/lib/links.ts`; adding a service to `services` creates its page, card, booking option and sitemap entry.

## Brand and tone

Warm, trustworthy, calm, patient-first and clear.

- Short sentences and everyday words. Explain a clinical term when it is needed.
- Say what happens and what the patient can do. No fear-based or pushy wording.
- No guarantees ("painless", "best") and no unverified claims about equipment, experience or qualifications.

## Design system

Light green and white. White is the primary surface colour; dark green is used for actions so that buttons stay readable.

| Token | Hex | Use |
| --- | --- | --- |
| `surface` | `#ffffff` | Primary background and cards |
| `mint-50`, `mint-100` | `#f2fbf5`, `#e2f6e9` | Alternating sections, headers |
| `mint-200` | `#c3ebd1` | Decorative borders only |
| `leaf`, `leaf-dark` | `#166534`, `#14532d` | Buttons, links, hover |
| `navy` | `#0f172a` | Headings and body text |
| `slate-body` | `#475569` | Secondary text |

- Spacing: Tailwind 4px scale; page width via `container`; sections via `<Section>` (`py-14 sm:py-20`).
- Shape: `rounded-2xl` cards, `rounded-full` buttons.
- Accessibility: WCAG 2.2 AA; text contrast at least 4.5:1; touch targets about 44px or more; visible focus; labelled fields; one `h1` per page; respect reduced motion.
- Mobile first: write the small-screen style, then add `sm:` and `lg:`.
- Light theme only.

## Content and privacy rules

- Health text is general information, summarised in our own words, with sources listed per service. A dentist should review it before launch.
- Clinic claims (`trustHighlights`, `trustReasons`) are tagged on screen until `confirmed: true`. Set it only after the clinic has checked the wording.
- Testimonials with `isSample: true` are labelled on screen. Never present invented feedback as real; publish real feedback only with consent.
- Pictures are local files in `public/images/`; no external image URLs. Never caption illustrations or stock photos as this clinic, its staff or patients.
- The `/book` form stores and sends nothing by itself. It validates (`src/lib/booking.ts`), shows a "ready to send" summary, and offers WhatsApp or a call. Never word it as a confirmed booking. Do not add data collection without a privacy notice. AYAN chat text goes to the server and, when a key is set, to the AI provider.

## Before launch

- [ ] Confirm the trust statements are true in daily practice
- [ ] Have the dentist review treatment text and FAQs
- [ ] Confirm `moderndenticare.in` is registered to the clinic
- [ ] Make the address, PIN code and hours match the Google Business Profile
- [ ] Replace illustrations with the clinic's own photos where wanted

## Accounts, reviews and AYAN memory (Supabase)
- Optional: needs `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Without them the site builds and works; login/review pages show a "not switched on" notice. Never use the service_role key.
- Setup: create a Supabase project, run `supabase/schema.sql` in the SQL editor, turn off Authentication → Email → "Confirm email", sign up with the clinic's email and link that account in `admins` (see comment in the file; admin rights use the account id), set Auth Site URL and redirect URL to https://moderndenticare.in.
- Reviews/comments live in `entries`. Only `status = 'approved'` is public (RLS). The clinic approves at `/admin/reviews`. Visitors can post without an account (`user_id` null; hidden spam field and a shared hourly cap). Signed-in authors see their own pending items.
- Doctor portal: `/doctor` (approved doctors and admins) and `/admin/doctors`. Tables `doctor_access`, `doctor_invites`, `clinic_contacts`, `restock_items`; access is `is_approved_doctor()` tied to `user_id`. Never grant access by email alone: pre-approval needs the one-time invite code. `doctor_access` changes only through SQL functions. Validation and filters are in `src/lib/portal/portal.ts`. Contacts and restocking hold no patient data
- Case discussions: `/doctor/cases` and `/doctor/cases/[id]`. Tables `clinical_cases`, `case_comments`, `case_photos` and the private Storage bucket `case-photos`. Anonymised only: never add fields for patient names or contact details. Keep the phone-number rule in `src/lib/portal/cases.ts` and `has_phone_number()` identical. Photos are redrawn in the browser to strip metadata, shown with 5-minute signed URLs (never `next/image` or a public URL), and their files are removed through the Storage API before the rows. Consent process and retention period still need the dentist’s decision
- Maps and Instagram: use `DirectionsLink`, `MapsLink` and `InstagramLink` from `src/components/ExternalLinks.tsx`. The Instagram name is `social.instagram` in `clinic.ts`; while empty, nothing is shown. Plain links only, no embeds
- Patient records: `/doctor/patients` and `/doctor/patients/[id]`. Tables `patients`, `patient_treatments`, `patient_xrays`, `patient_audit` and the private bucket `clinical-xray-vault`. This is identifiable health data: it stays in these tables only (never in cases, AYAN, analytics, logs, URLs or page titles). Only admins delete patients and treatments. Codes come from the database. RVG/OPG/CBCT files are stored unaltered; other images are redrawn. Use invented patients in demos and tests. Before real use: backups, two-step login, consent and retention decisions
- Billing and finance: `/doctor/billing`, `/doctor/billing/[id]` (printable) and `/doctor/finance` (admin only). Money maths is in paise in `src/lib/portal/billing.ts`; the database trigger recalculates every total and numbers invoices. Never add update or delete on invoices or payments: use `record_invoice_payment` and `void_invoice`. Finance income = invoice payments by payment date plus manual entries. Tax is allowed only when `taxDetails.gstin` is set in `clinic.ts`; do not state GST rules on screen. CSV cells go through `csvCell`
- WhatsApp: `/api/whatsapp/webhook` (Meta Cloud API) answers through the same AYAN pipeline as the website chat (`askAyan` in `src/lib/whatsapp/handler.ts`): urgent check first, then the AI, then keyword answers. The sender's number is never sent to the AI and never stored; only a hash of each message id is kept (`claim_whatsapp_message`). Verify the signature before reading anything; secrets only in env vars
- Booking requests from chat: typed tools in `src/lib/ayan/booking-tools.ts`. The model may call `get_clinic_hours`, `check_booking_request` and `prepare_booking` (shows `ChatBookingCard`). Only the card posts personal details, to `/api/bookings`, which saves through the `create_booking` SQL function. Never give the model a tool that takes names or phones, never log them, and never word a request as confirmed. Admins manage them at `/admin/bookings`; nothing notifies the clinic
- Admin analytics at `/admin/analytics`: reads `ayan_analytics` under the same `is_admin` / RLS check as reviews (`src/lib/supabase/useAdmin.ts`). Aggregation is in `src/lib/ayan/stats.ts`. Tokens and cost are estimates from `costAssumptions` there; update it if the model or price changes
- AYAN memory: signed-in visitors' chats are saved in `chat_messages` and reloaded on open; they can delete them (chat header or /account).
- AYAN "RAG": `src/lib/ayan/knowledge.ts` does keyword (TF-IDF style) retrieval over the clinic's own content; the `search_clinic_knowledge` tool feeds results to the model. It is not vector-embedding search.
- Keep `/login`, `/signup`, `/account`, `/admin`, `/doctor` noindex. Update `/privacy` if data handling changes.

## Quality, testing and operations
- Tests: `npm run test:unit` (Vitest, `tests/unit`), `npm run test:e2e` (Playwright, `tests/e2e`, runs against production builds on ports 3100 and 3101). Before e2e run `npm run build && npm run build:e2e` (or `npm run test:e2e:full`). The AI endpoint is mocked in e2e; unit tests never call the network.
- `NEXT_PUBLIC_*` values are fixed at build time, so the "Supabase missing" e2e project uses a second build in `.next-unconfigured`.
- AYAN evals: `npm run test:evals` (`tests/evals`, fake model, no network). `npx vitest run` runs unit tests and evals
- CI: `.github/workflows/ci.yml` (lint, typegen + tsc, unit + evals, build, e2e) with dummy Supabase values; no secrets needed.
- AYAN guardrails: `src/lib/ayan/validate.ts` (payload checks), `ratelimit.ts` (per IP 12/min, per signed-in user 30/min, best-effort per instance), `analytics.ts` (writes `ayan_analytics` via the `ayan_log` / `ayan_feedback` SQL functions; no message text, no user id). Feedback route `/api/chat/feedback`.
- Database: every table has RLS; see the policy comments and the verification checklist at the bottom of `supabase/schema.sql`. Re-run the whole file after pulling schema changes.
- Error screens: `src/app/error.tsx`, `global-error.tsx`, `not-found.tsx`. Client calls to Supabase and AYAN must catch failures and show a friendly message (`src/lib/supabase/errors.ts`).
