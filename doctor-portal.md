# Doctor and clinic operations portal

As of 6 Dec 2026: the portal, case discussions, Maps and Instagram links are on GitHub `main`. Patient records and billing/finance were built on local branches (`patient-ehr`, then `clinic-billing` on top of it) and delivered as a zip. Check GitHub before assuming they are there.

## Pages
- `/doctor`: approved doctors and admins. Contacts & Labs and Restock Inventory.
- `/doctor/patients`, `/doctor/patients/[id]`: patient records, treatment log (FDI teeth), X-ray vault.
- `/doctor/billing`, `/doctor/billing/[id]`: itemised invoices, payments, voids, printable receipt (print dialog saves PDF).
- `/doctor/finance`: admin only. Monthly income and expense ledger, totals, category breakdown, CSV export.
- `/doctor/cases`, `/doctor/cases/[id]`: anonymised case discussions with photos and comments.
- `/admin/doctors`: admins approve, revoke and invite.

## Decisions
- An email alone never grants access (sign-up does not verify it). Pre-approval uses a one-time code.
- Cases stay anonymised and are not linked to patient records.
- Patients: approved doctors read, add and edit. Only admins delete patients and treatments. Treatment edits: author or admin. X-ray deletion: uploader or admin. An admin-only history logs additions, changes and deletions, not views.
- X-ray bucket `clinical-xray-vault` is private, JPEG/PNG/WebP up to 10 MB, 5-minute signed links. RVG/OPG/CBCT stored unaltered; other photos redrawn.
- Invoices: the database calculates totals, status and yearly numbers (INV-2026-0001). No editing or deleting: void with a reason (creator or admin). Payments are kept in `clinic_invoice_payments`; refunds are admin only and must happen before voiding a paid bill.
- Ledger: admin only (recommended because it holds salaries; the user did not object). Deleted entries are copied to `clinic_ledger_deletions`.
- Finance income = invoice payments by payment date plus manual income entries. Cash figures, not tax accounts.
- Tax is off until `taxDetails.gstin` is filled in `src/data/clinic.ts`. Which services attract GST is a question for an accountant.
- Bills keep the patient's name and phone if the patient record is deleted (stated on the privacy page).

## Before real patient data
- Backups and enough storage (Supabase free plan was not enough when checked).
- Two-step login for doctors and admin.
- Consent process and record retention (ask a lawyer).
- Demonstrate with invented patients only.

## Setup on the live site
1. Re-run the whole of `supabase/schema.sql` in the Supabase SQL editor.
2. In Supabase Storage, confirm `case-photos` and `clinical-xray-vault` are not public, then test with harmless images.
3. Create a test invoice, take a part payment, and check it appears on `/doctor/finance`.
