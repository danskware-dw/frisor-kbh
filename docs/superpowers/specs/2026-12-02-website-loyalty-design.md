# FRISØR KBH website loyalty card design

Date: 2026-12-02
Status: revised to the agreed customer-scans-salon-QR flow, with persistent email-linked customer records and staff approval in the dashboard. Planning defaults remain identified below; implementation has not started.

## Purpose and agreed rules

Encourage repeat visits through a personal digital stamp card inside the customer’s website account. The customer scans the salon QR code, logs in, and requests a stamp. Ahmad sees the email-linked customer record and request in his dashboard, then confirms the paid visit to award one stamp. No separate salon app or Apple/Google issuer account is needed for this version.

- Five paid visits earn one free haircut, redeemable from the next visit.
- Any paid service qualifies: haircut, beard trim, or both.
- One physical visit earns one stamp, regardless of the number of services or booking records.
- Ahmad confirms attendance and payment; making a booking does not award a stamp.
- Beard services and extras are charged separately when redeeming the free haircut.
- A free haircut does not earn a stamp.
- The website account, personal stamp card, shared salon QR code, and email-linked admin dashboard are the launch scope. Wallet integration is optional future work.
- Customer requests do not change balances until Ahmad approves them. Customer identity comes from the verified login session.

## Explicit defaults for this plan

These resolve details not expressly selected by the owner and can be changed before implementation:

- The reward is one standard adult haircut, mapped to the salon's existing treatment catalogue before launch. Premium upgrades are charged separately, with the charge shown before redemption.
- A visit using a reward earns no stamp, including when extras are paid for during that visit.
- Stamps and rewards do not expire in version 1. No historic visits are imported automatically.
- A customer may postpone redemption. Further paid visits continue earning stamps; each five stamps can fund one reward. Redemption consumes five stamps, preserving any surplus.
- Enrollment uses a verified email address, matching the existing booking identity. Phone and name help staff find customers but do not grant customer access.
- Walk-ins can enroll and earn stamps through the same admin flow. Enrollment is not marketing consent.
- Only active users with the existing `admin` role can award, redeem, or correct visits. Managers remain unable to mutate loyalty records.
- The salon QR code opens the public visit-request page; it contains no customer details or approval authority.
- A member has at most one pending request at a time. Requests expire after two hours; an expired request earns nothing and can be resubmitted. These are operational defaults, not restrictions on the number of genuine visits in a day.

## Current project and integration points

The repository is `/Users/raed22/Desktop/Ahmad Frisøer /Ahmad`.

- Next.js 16.3.1, React 19.2.8, TypeScript, Tailwind, Drizzle/Postgres, Supabase admin authentication, and Resend are already present.
- `src/lib/db/schema.ts` contains customers and bookings. Booking creation reuses customers by normalized email; the customer email index is not unique. Check duplicate emails before linking members; do not silently merge customer histories.
- `src/app/admin/bookings/actions.ts` contains `completeBookingAction`, which checks the appointment has ended. Completion and haircut reminders are currently uncommitted work; preserve that work.
- Booking records each describe one treatment. A loyalty visit must therefore be a separate entity capable of linking several bookings.
- There is no payment integration in the inspected flow. A stamp requires explicit staff confirmation of payment, not a claim that the system verified a payment processor.
- `src/lib/notifications/haircut-reminders.ts` and `vercel.json` contain ongoing reminder work. Loyalty must preserve its schedule, consent, and unsubscribe behavior.

## Customer experience

1. Scan the shared QR code displayed at the salon, opening `/kundeklub/besoeg`. The website navigation also links to `/kundeklub` for joining and viewing the card.
2. If signed out, sign up or log in using a verified email link. Return to the visit page after login, using only an allowlisted local return path. Email preview bots must not consume the login link.
3. See the saved personal card and current balance. Returning customers retain the same member record and history across logins and devices.
4. Tap “Anmod om stempel”, or “Brug min gratis klipning” when a reward is available. The authenticated POST creates a pending request, with identity derived from the session.
5. See “Afventer godkendelse”. Scanning, opening the page, or submitting the request does not award a stamp or consume a reward.
6. Ahmad sees the request, customer name, verified email, stamp total, available rewards, and recent visits. He confirms the paid visit or reward redemption.
7. The card updates after approval. After five paid visits it displays “Din gratis klipning er klar”. Rejected and expired requests show a clear status without changing the balance.

Public copy: “Saml stempler ved 5 betalte besøg – så får du en gratis klipning.” Do not advertise “every sixth visit is free”: only the specified haircut is free, and redemption can be postponed.

Use FRISØR KBH branding, legible progress text, reward status, request status, and a booking link. Stamp artwork supplements the numeric balance; it must not be the only indication of progress. Private pages use no-store responses, noindex metadata, and exclude analytics containing member data.

The shared salon QR opens the request flow for whoever is logged in. Personal customer QR codes and an in-app camera scanner are unnecessary for this version. Customers can use their phone's normal camera; provide a short printed website address for people unable to scan.

## Staff experience and visit identity

Add `/admin/loyalty` with two views: pending requests and a persistent customer directory. Add a pending-request count/link on the existing admin home page so Ahmad can find new requests quickly.

Each customer row shows name, verified email, current stamp balance, available rewards, and last approved visit. Search by name/email, paginate the directory, and open a detail view containing paid visits, reward redemptions, corrections, and pending/resolved requests. Store membership by stable member ID; the verified normalized email identifies the account at signup and login. Refreshing or logging out must not erase the record or balance.

Pending rows show the same customer identity and current balance, request type, submission time, and Approve/Reject controls. Customer details are shown only to authorized staff and the owning customer. Resolve requests with the current database state, not the balance displayed when the request was first opened.

For a booking, approval includes explicit paid-visit confirmation and optional selection of other bookings in the same visit. Complete the selected eligible bookings, record one loyalty visit, and mark the request approved atomically. Non-members can still have bookings completed without joining.

For a walk-in, approve the pending request after staff confirm the services are paid; booking links are optional. A customer unable to use their phone can be found by staff in the directory and receive a manually confirmed visit. Generate a request ID once for manual forms and reuse it across retries. Show recent visits before submission. Staff can attach additional bookings/services to an existing visit instead of awarding another stamp.

If a request relates to a visit already recorded through a booking or manual action, allow staff to link it to that existing same-member, same-kind visit and close the request without awarding again. Never infer that two requests are two paid visits. Do not equate “visit” with a calendar day: two genuinely separate visits can occur on the same day.

Before a haircut reward is used, staff select the eligible haircut and confirm any paid extras separately. The reward must have existed before that visit; visit 5 cannot both earn the fifth stamp and consume the resulting reward.

Allow an admin to void an erroneous visit with a required reason. Retain the original record and actor/timestamps. Reject a correction that would make the balance negative; first undo the dependent redemption through an audited correction. Do not delete history or expose an unrestricted balance editor.

## Data and invariants

Add server-only tables through the existing Drizzle migration workflow:

- `loyalty_members`: member ID, unique normalized verified email, optional customer link, display name/phone for walk-ins, credential version, active flag, timestamps.
- `loyalty_requests`: member, kind (`stamp` or `reward`), status (`pending`, `approved`, `rejected`, `expired`), submission/expiry/resolution timestamps, resolving admin, and approved visit link. One pending request per member; retries return it. Read/approval paths treat overdue pending rows as expired before reuse.
- `loyalty_visits`: member, unique idempotency request ID, happened-at timestamp, actor, kind (`paid` or `reward`), payment attestation for paid visits, reward treatment for redemption, and optional void actor/reason/time.
- `loyalty_visit_bookings`: booking-to-visit links, with one active ownership of each booking; corrections must deliberately release/reassign links rather than silently double-count.
- `loyalty_access_tokens`: hashed one-time email tokens, proposed enrollment fields, expiry/use timestamp, and hashed rate-limit identifiers. Remove expired personal data on a documented retention schedule.

Compute balance from non-void visits: `paidVisitCount - 5 * redeemedRewardCount`. Available rewards are `floor(balance / 5)`; next-cycle progress is `balance % 5`. If any reward is available, show the ready state as well as surplus progress. Do not discard surplus stamps on redemption.

Lock the member row for every award, redemption, and correction. Enforce request idempotency, booking ownership, and reward sufficiency inside the same transaction. Lock the request row as part of approval, and commit its resolution with the visit. Request rejection/expiry does not change balances. Concurrent approval, rejection, and retries must resolve once; repeat approval returns its existing visit. A lost network response must not award another stamp when the staff retries. Revalidate the staff view after commit; the customer card retrieves the committed summary from the server.

Enable RLS and deny direct anonymous/customer-role table access. Existing server routes perform explicit member or admin authorization. Retain the repo's Drizzle migration source of truth; do not introduce a second migration system.

## Customer access

Reuse Resend for one-time links; no customer password or separate native app is required. Tokens contain at least 256 bits of randomness, are stored hashed, expire after 15 minutes, and are consumed only by POST. GET shows a confirmation page. The confirmation establishes a signed, Secure, HttpOnly, SameSite=Lax customer cookie valid for 365 days (customers return every 3–6 weeks; a shorter session forces a login at the counter), containing only member ID, credential version, and expiry. Validate active membership/version on each private request.

Use a server-only signing secret, constant-time signature comparison, and origin validation for mutations. Customer access stays separate from the existing admin session. Provide logout and email-link recovery. Limit email requests to 3 per address per 15 minutes and 20 per IP per hour using durable storage; return the same response for existing and new members. Do not attach a new member to an existing customer until email ownership is verified. The shared salon QR page must not expose customer details before login. Customer request endpoints resolve member identity from the session and reject cross-member manipulation.

## Salon QR, request lifecycle, and refresh

Generate a printable QR image for the public HTTPS `/kundeklub/besoeg` URL. No custom camera permission or decoder is needed: customers scan using their normal phone camera. A copied QR can open the same page elsewhere; it is not proof of attendance. Approval always requires Ahmad to verify the real paid visit or haircut reward use.

GET renders a page and never creates a request. POST requires a valid customer session, origin validation, and an enabled programme. Permit one pending request per member; serialize submissions on the member row. Repeated scans/taps return that request. Expire it after two hours, allow a new request afterward, and display the resolved status to its owner. Reject a reward request if no reward is currently available and recheck availability during approval. Do not silently convert a rejected or expired request into a visit. Rate-limit new requests to five per member per hour; retries of the same pending request do not consume additional allowance.

The card loads the latest server summary and latest request on page load, on returning to the tab, and every 15 seconds while visible and online. Also provide an “Opdater kort” button. Use an authenticated `/api/loyalty/card` endpoint that resolves membership from the session. Refresh the pending queue/count at the same interval on visible admin pages, plus after staff actions; provide manual refresh. Cancel background polling and prevent older responses from replacing newer state.

If offline or a refresh fails, show the last-known card/request with a stale-state message and retry control. Do not claim approval until the server confirms it. Staff cannot award or redeem offline in version 1. Both the dashboard and customer card use the same stored visit ledger, never separate counters in browser storage.

Apple/Google wallet buttons, provider accounts, signing certificates, wallet sync tables, push delivery, and wallet retry cron are excluded from this release. They can be added later without changing how paid visits earn rewards.

## Global constraints

- Danish customer-facing copy; salon time zone `Europe/Copenhagen`.
- Five paid visits earn one free standard haircut; one physical visit earns at most one stamp.
- A reward-redemption visit earns no stamp, including paid extras.
- The personal card lives in the customer website account; no Apple/Google wallet integration is required for launch.
- Customers scan the shared salon QR; Ahmad approves requests in a dashboard showing saved email-linked membership and balances.
- Preserve existing uncommitted booking/reminder work and use the repository's Drizzle migrations.
- No production database changes, provider account creation, customer emails, or deployment during planning.
- Read installed Next.js documentation and current provider documentation before implementation; do not upgrade the application framework for this feature.

## Acceptance and rollout

Demonstrate customer signup/login, displaying the same personal card on return, five mixed-service paid visits, one reward redemption, and a new stamp on the next paid visit. Exercise multi-booking visits, walk-ins, repeat clicks, concurrent redemption, voids, wrong-member access, expired login links/requests, simultaneous approve/reject, lost network responses, and copied salon QR codes. Verify customer directory/email search, persistent history after logout, and a request linked to an already-recorded visit without a duplicate stamp. Confirm the reward applies only to the configured haircut and that the visible customer card reflects a committed stamp within the next successful refresh.

Use synthetic accounts and a test database first. Pilot the customer and staff website flows with Ahmad using two phones; test iPhone Safari and Android Chrome. Publish the enrollment link and salon QR code only after the pilot passes. A server-side `LOYALTY_ENABLED` flag gates enrollment and mutations; when disabled, show members a temporary-unavailable message and preserve their balances.

No expiry, referral programme, payment/POS integration, SMS/WhatsApp campaign, wallet integration, or historical stamp import is included in this release.
