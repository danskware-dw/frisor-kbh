# Loyalty fixes — 2 December 2026

## One visit, one stamp

The booking shortcut and QR approval use the same member lock. Before adding a stamp, the shortcuts check for an active visit recorded today (Europe/Copenhagen) or associated with the selected booking date. A retry of an already linked booking still returns its original visit.

When another visit might be the same encounter, the booking shortcut stops and links to the customer card. It does not merge appointments automatically: customers can make separate visits on the same day.

On the customer card:

- Select all appointments from one visit when recording it.
- If a service belongs to an existing paid visit, use **Knyt til besøg** in its history. No additional stamp is awarded.
- If a customer scans after their visit was recorded, link the request to that existing visit.
- For a genuinely separate paid visit, explicitly confirm **Dette er et nyt, separat besøg** when approving a pending request. Manual visit registration remains available with its payment/visit confirmation.
- A reward visit still earns no stamp. The shortcut also stops when an existing reward could be the same visit; extra services must not be recorded as another paid visit.

## Receipt delivery

A receipt's complete message, sender, reply address and card link are saved before the first send. Concurrent or repeated attempts reuse the same provider key and exact message, even if the customer's balance changes. A successful send is recorded and skipped on subsequent attempts. Replayed booking and visit actions can retry failed receipts without awarding another stamp.

Retries stop 23 hours after preparation, before Resend's 24-hour deduplication window ends. An unresolved send after that point needs an operator to check delivery in Resend; do not generate a fresh provider key blindly. There is no new background retry job.

Saved messages contain customer information and a login link. They remain in the private RLS-protected visits table and are excluded from customer and staff browser responses. Include them when fulfilling account/data deletion requests.

## Deployment

Apply `drizzle/0007_loyalty_receipts.sql` after migrations 0005 and 0006, before deploying this code. It adds three nullable columns to `loyalty_visits`; existing visits and balances are preserved. The corresponding Drizzle snapshot and journal entry are included. Migration execution should follow the project's existing database migration process, not `db:push`.

The migration has been exercised in isolated test schemas only. No production migration or deployment was performed during this fix.

## Verification

Regression coverage includes QR-before-booking, simultaneous approval, two service bookings, explicit grouping, late QR requests, a genuinely separate visit, exact email retries after a lost response and balance change, concurrent receipt preparation, successful-send suppression, deduplication-window expiry, and exclusion of saved messages from browser history data. All test email deliveries are mocked.

Verified locally: **93/93 tests passed**, production build passed, and ESLint reported no errors (one existing GoogleAds warning). Browser verification confirmed the booking shortcut's duplicate warning and customer-card link, the unchecked separate-visit confirmation, and linking a pending request to an existing visit with the balance unchanged at four. Next.js reported no compilation or runtime issues. Physical-phone and live-email testing were not performed.
