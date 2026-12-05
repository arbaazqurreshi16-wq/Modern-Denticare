# Doctor and clinic operations portal

Portal built 5 Dec 2026 and now on GitHub `main`. Case discussions built the same day on a local `doctor-cases` branch (check GitHub before assuming it is there).

## Pages
- `/doctor`: approved doctors and admins. Contacts & Labs (admins add, edit, delete) and Restock Inventory.
- `/doctor/cases`, `/doctor/cases/[id]`: anonymised case discussions with photos and comments.
- `/admin/doctors`: admins approve, revoke and invite.

## Decisions
- Sign-up does not verify email, so an email alone never grants access. Pre-approval gives a one-time code (7 days) shared privately. Confirm a person by phone or in person before approving.
- Cases hold no patient names or contact details. Phone-like text is rejected; a consent checkbox is required.
- Photos: private bucket `case-photos`, JPEG/PNG/WebP up to 5 MB, 12 per case, redrawn in the browser to strip metadata, 5-minute signed links. Only the case author or an admin adds or removes them.

## Open for the dentist
- How patients give consent, and how long cases are kept.

## Setup on the live site
1. Re-run the whole of `supabase/schema.sql` in the Supabase SQL editor (it also creates the private bucket).
2. The admin account must be linked in `public.admins`.
3. In Supabase Storage, confirm `case-photos` is not public, then test one upload.
