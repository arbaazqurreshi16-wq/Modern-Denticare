# Doctor and clinic operations portal

Built 5 Dec 2026 (local commit de76a47 on branch `doctor-portal`; not pushed to GitHub from the session).

## Pages
- `/doctor`: approved doctors and admins. Contacts & Labs (admins add, edit, delete) and Restock Inventory.
- `/admin/doctors`: admins approve, revoke and invite.

## Decision: invite codes
Sign-up does not verify email, so an email alone never grants access. Pre-approval gives a one-time code (7 days) that the admin shares privately. Access is tied to the account ID. Before approving a request, confirm the person by phone or in person.

## Setup on the live site
1. Re-run the whole of `supabase/schema.sql` in the Supabase SQL editor.
2. The admin account must be linked in `public.admins` (see the comment in that file).
3. Add contacts at `/doctor` while signed in as admin.

No patient data belongs in the portal.
