# Website Loyalty Card Implementation Plan

> **For agentic workers:** Use `executing-plans` to implement this plan task-by-task. Use `subagent-driven-development` only if the user chooses delegated execution. Steps use checkbox syntax for tracking. Read the design and this plan before implementing.

**Goal:** Give FRISØR KBH customers a personal card in their website account and a salon QR they scan to request staff-approved visits; five paid visits earn one free haircut.

**Architecture:** Keep membership, visits, reward decisions, and audit history in the existing server/Postgres application. Customers scan a shared salon QR, log in, and request a stamp or reward redemption. Ahmad approves requests in a dashboard with persistent email-linked customer records and visit history. Refresh the customer card from the server after changes, with no wallet-provider infrastructure.

**Tech Stack:** Existing Next.js 16.3.1, React 19.2.8, TypeScript, Tailwind, Drizzle/Postgres, Supabase admin authentication, Resend, Node test runner. Select and pin a QR rendering dependency after checking current primary documentation.

**Spec:** [Website loyalty card design](../specs/2026-12-02-website-loyalty-design.md).

**Execution status:** Planning only. No application changes, migrations, emails, or provider setup performed. The user requested this written step-by-step plan and subsequently clarified that the personal card should live inside the website account, customers should scan the salon QR, and the dashboard should show saved email-linked stamp totals. Planning defaults in the design remain visible for review.

## Global Constraints

- Danish customer-facing copy; salon time zone `Europe/Copenhagen`.
- Five paid visits earn one free standard haircut; one physical visit earns at most one stamp.
- A reward-redemption visit earns no stamp, including paid extras.
- The personal card lives in the customer website account; no Apple/Google wallet integration is required for launch.
- Customers scan the shared salon QR; Ahmad approves requests in a dashboard showing saved email-linked membership and balances.
- Preserve existing uncommitted booking/reminder work and use the repository's Drizzle migrations.
- No production database changes, provider account creation, customer emails, or deployment during planning.
- Read installed Next.js documentation and current provider documentation before implementation; do not upgrade the application framework for this feature.

## Review Focus

1. Several booking rows can describe one real visit; staff must group them, and retries must not add stamps (Tasks 1 and 3).
2. A reward may remain unused while paid visits continue; preserve surplus stamps and show both ready rewards and next-cycle progress (Tasks 1 and 4).
3. Email previews, duplicate customer emails, and shared devices must not grant the wrong member access or replace the admin session (Task 2).
4. A copied salon QR, simultaneous approval/rejection, or a reversed earning visit must not spend an unavailable reward (Tasks 1 and 3).
5. Repeated scans, expired requests, an already-recorded booking visit, and lost network responses must not create duplicate stamps or misleading request status (Tasks 1, 3, and 4).

## Preparation and file map

Before execution, record the existing dirty worktree and coordinate with any active reminder work. Do not stash, overwrite, or commit another task's changes. Use selected hunks when a task touches an already-modified file. Read `AGENTS.md` and the installed Next.js guides for route handlers, server actions, and cookies.

New domain files live in `src/lib/loyalty/`. Customer routes live under `/kundeklub`, staff routes under `/admin/loyalty`, and the session-authorized card summary endpoint is `/api/loyalty/card`. Keep shared types in `src/lib/loyalty/types.ts` and test database fixtures in `tests/helpers/loyalty.ts`.

Use `npm run db:generate` for migration generation after checking the current Drizzle journal. Do not assume the next migration number: there are already uncommitted `0004` reminder changes. Keep generated SQL, snapshot, and journal consistent. Read current Supabase security documentation before touching tables; this plan uses the existing Drizzle migration authority.

## Task 1: Membership and visit ledger

**Files:** Create `src/lib/loyalty/types.ts`, `ledger.ts`, `requests.ts`, `queries.ts`, `config.ts`, `tests/loyalty-ledger.test.ts`, and `tests/helpers/loyalty.ts`; modify `src/lib/db/schema.ts`; generate Drizzle SQL/metadata.

**Interfaces:** Export `LoyaltySummary = { memberId: string; stampBalance: number; availableRewards: number; progress: number }`. Export `VisitInput = { memberId: string; requestId: string; bookingIds: string[]; happenedAt: string; kind: 'paid' | 'reward'; paidConfirmed: boolean; rewardTreatmentId?: string }`. `recordVisit(input: VisitInput, actorId: string): Promise<{ visitId: string; summary: LoyaltySummary; replayed: boolean }>`; `voidVisit(visitId: string, reason: string, actorId: string): Promise<LoyaltySummary>`; `getSummary(memberId: string): Promise<LoyaltySummary>`. Actor authorization is enforced in these mutation services as well as the UI boundary. Add `LoyaltyRequest = { id: string; memberId: string; kind: 'stamp' | 'reward'; status: 'pending' | 'approved' | 'rejected' | 'expired'; submittedAt: string; expiresAt: string; visitId: string | null }`. `submitVisitRequest(memberId: string, kind: 'stamp' | 'reward'): Promise<LoyaltyRequest>` uses session-derived identity. `resolveVisitRequest(requestId: string, decision: 'approve' | 'reject', actorId: string, details?: { bookingIds: string[]; paidConfirmed: boolean; rewardTreatmentId?: string; existingVisitId?: string }): Promise<LoyaltyRequest>` resolves atomically and can link an already-recorded same-member/same-kind visit without awarding again.

- [ ] Add isolated Postgres test fixtures following the existing database test pattern; provide member/admin/booking factories, cleanup, and a provider-free test environment.
- [ ] Write failing tests: five different paid services produce `stampBalance === 5`, `availableRewards === 1`; six paid visits then redemption leave `stampBalance === 1`; a redemption earns zero stamps; no reward at four stamps; retry and concurrent identical requests produce one visit; one booking cannot fund two visits; a reward cannot be earned and redeemed in the same encounter; a negative-balance void is rejected; unauthorized actors cannot mutate; repeated submissions share one pending request; two-hour expiry and the five-new-requests/hour limit are enforced; approval/rejection races resolve once; request approval linking an existing visit leaves the balance unchanged.
- [ ] Run `NODE_ENV=test node --import tsx --test tests/loyalty-ledger.test.ts`; confirm failures describe missing behavior.
- [ ] Implement the five tables in the design, constraints, member row locks, immutable visit history with void metadata, request lifecycle, and balance computation. Create/resolve requests under member/request locks, enforce one pending request, and commit approval plus visit changes atomically. Link only eligible ended bookings belonging to that member; verify payment attestation. Allow walk-ins with no booking IDs. Add `attachBookings(visitId: string, bookingIds: string[], actorId: string): Promise<void>` to group services without creating another stamp.
- [ ] Generate/review the migration and apply it only to an isolated test environment; verify RLS denies direct public access and the existing schema remains intact.
- [ ] Run the targeted tests to PASS. Commit only this task's changes, preserving unrelated existing hunks.

**Done when:** Five mixed-service paid visits earn exactly one reward, including under repeated or simultaneous requests.

## Task 2: Verified customer enrollment and recovery

**Files:** Create `src/lib/loyalty/access.ts`, `src/app/kundeklub/actions.ts`, `src/app/kundeklub/bekraeft/route.ts`, `tests/loyalty-access.test.ts`; reuse `src/lib/notifications/provider.ts` without changing reminder semantics.

**Interfaces:** `requestMemberLink(input: { name: string; email: string; phone: string }, ipKey: string): Promise<void>`; `consumeMemberLink(token: string): Promise<{ memberId: string; cookieValue: string }>`; `getMemberSession(cookieValue: string | undefined): Promise<{ memberId: string } | null>`. Provide a logout action that clears only the loyalty cookie.

- [ ] Write failing tests for normalized email reuse; verified ownership before linking; duplicate customer email records requiring staff resolution; 15-minute expiry; one-time POST consumption; GET preview leaving the token usable; rate limits from the design; invalid cookie signatures/versions; separation from the admin cookie, and an allowlisted return to `/kundeklub/besoeg` after verification. Mock email delivery.
- [ ] Run `NODE_ENV=test node --import tsx --test tests/loyalty-access.test.ts`; verify intended failures.
- [ ] Implement hashed random email tokens, durable request limits, confirmation POST, signed 30-day customer sessions, logout, and recovery. Public responses must not reveal membership. Use the existing Resend sender and server-only `LOYALTY_SESSION_SECRET`; never print credentials or full token URLs.
- [ ] Run targeted tests to PASS and verify no real email is sent in tests. Commit the task's files.

**Done when:** A customer can enroll or recover their own membership without a password, and an unverified person cannot obtain their card.

## Task 3: Ahmad's customer dashboard and request approvals

**Files:** Create `src/app/admin/loyalty/page.tsx`, `src/app/admin/loyalty/[id]/page.tsx`, `src/app/admin/loyalty/actions.ts`, `src/app/api/admin/loyalty/requests/route.ts`, `src/components/admin/LoyaltyManager.tsx`, `src/components/admin/LoyaltyPendingRequests.tsx`, `tests/loyalty-admin.test.ts`; modify `src/app/admin/page.tsx`, `src/components/admin/AdminSidebar.tsx`, `src/app/admin/bookings/actions.ts`, and `src/app/admin/bookings/[id]/page.tsx`.

**Interfaces:** Server actions `recordLoyaltyVisitAction(input: VisitInput)`, `voidLoyaltyVisitAction(visitId: string, reason: string)`, and `attachLoyaltyBookingsAction(visitId: string, bookingIds: string[])` authorize the current admin and invoke Task 1. `listMembersForAdmin(input: { query: string; page: number }): Promise<{ rows: Array<{ memberId: string; name: string; email: string; stampBalance: number; availableRewards: number; lastVisitAt: string | null }>; total: number }>` searches name/email in pages of 25; `listPendingRequestsForAdmin(): Promise<LoyaltyRequest[]>` returns active requests. Enforce authorization in both queries and include member names, verified emails, and live summaries in the protected API view. `resolveLoyaltyRequestAction(requestId, decision, details)` invokes Task 1 after `requireAdmin`. Completion with loyalty uses the same transaction as the booking status transition; expose a transaction-aware ledger entry point instead of duplicating its business rules.

- [ ] Write failing tests for completed unpaid bookings receiving no stamp, a grouped haircut/beard visit receiving one stamp, a walk-in retry receiving one stamp, inactive admin/manager rejection, and concurrent reward redemption producing exactly one success. Check that unrelated customer bookings cannot be attached. Test email/name search, directory pagination, saved balances after a new session, pending-count refresh, unauthorized directory access, one approval changing both dashboard and card totals, and rejection leaving totals unchanged.
- [ ] Run `NODE_ENV=test node --import tsx --test tests/loyalty-admin.test.ts`; confirm the missing behaviors fail.
- [ ] Build the persistent customer directory with verified email, name, stamp balance, available rewards, last visit, and a detail/history screen. Add the pending queue with Approve/Reject controls and a pending-count link on the admin home page. Include group/attach controls, a paid confirmation, reward treatment selection, audited corrections, and manual staff-recorded visits as a fallback. Reuse the pending request ID on retries; require an authenticated POST for mutations. Refresh visible queues/counts every 15 seconds and after actions, pause hidden-page polling, and ignore stale responses.
- [ ] Preserve the existing appointment end-time check and reminder behavior. Keep the existing non-member completion path. Reject cancellation/changes that would leave a linked awarded visit inconsistent, with a clear instruction to correct the loyalty record first.
- [ ] Run targeted tests to PASS and manually check mobile pending requests, email search, customer details, keyboard access, two same-day separate visits, and grouping several services. Confirm a manually recorded visit can resolve a later customer request without a second stamp. Commit only scoped changes.

**Done when:** Ahmad can handle bookings and walk-ins from his phone, with one stamp per paid visit and explicit reward confirmation.

## Task 4: Customer card, salon QR, and visit requests

**Files:** Create `src/app/kundeklub/page.tsx`, `src/app/kundeklub/kort/page.tsx`, `src/app/kundeklub/besoeg/page.tsx`, `src/app/api/loyalty/requests/route.ts`, `src/app/api/loyalty/card/route.ts`, `src/components/loyalty/LoyaltyCard.tsx`, `src/components/loyalty/JoinForm.tsx`, and `tests/loyalty-card.test.ts`; modify `src/data/site.ts`, `src/components/booking/BookingWizard.tsx`, and `src/app/privatlivspolitik/page.tsx` where the membership purpose needs documenting.

**Interfaces:** `LoyaltyCard` consumes Task 1's summary plus the member's display name, verified email, and latest request. `POST /api/loyalty/requests` accepts only `{ kind: 'stamp' | 'reward' }`, derives member ID from Task 2's session, validates origin, and invokes Task 1's `submitVisitRequest`. `GET /api/loyalty/card` returns that view for Task 2's signed-in member with `Cache-Control: no-store`; it returns 401 without a valid session and never accepts a caller-selected member ID.

- [ ] Write and run failing `tests/loyalty-card.test.ts` cases for missing/expired session, wrong-member requests, private response headers, latest committed balance, QR GET causing no mutation, request POST using the session identity, repeated clicks returning the same pending request, and approved/rejected/expired state displays. Run with `NODE_ENV=test node --import tsx --test tests/loyalty-card.test.ts`.
- [ ] Build the public terms/join page, verification confirmation screen, private member card, recovery/logout, and booking link. Build `/kundeklub/besoeg` with “Anmod om stempel”, eligible reward requests, and the pending/resolved status. Generate a printable shared salon QR for that URL plus a readable short address; no personal QR or in-app scanner is needed. Add five stamp spaces plus a distinct gift indicator. Include available reward count and surplus progress when the customer delays redemption.
- [ ] Add “Kundeklub” navigation and a confirmation-page invitation without exposing a member card solely because a booking supplied an email address. Gate public enrollment through `LOYALTY_ENABLED`.
- [ ] Check mobile and desktop states for 0, 4, and 5 stamps; 6 stamps with an unused reward; and 1 stamp after redemption. Verify text contrast, keyboard focus, screen-reader progress, loading/error states, and noindex/no-store private pages. Public terms must match the configured reward treatment and extras rule.
- [ ] Implement authenticated refresh on load/focus, every 15 seconds while visible and online, and an “Opdater kort” button. Show stale/offline states and stop background polling. Show the same saved member record on every login and include request status; display no Apple/Google buttons.
- [ ] Run the card endpoint tests to PASS. On two phones, have the customer scan the salon QR and submit a request, then have Ahmad approve it. Verify the customer card and dashboard directory show the same updated balance within the next successful refresh. Check the printed-link fallback, rejected/expired requests, and a dropped response followed by retry.
- [ ] Commit the UI and copy changes after visual verification; do not add tests that merely mirror markup.

**Done when:** Customers can understand the offer, join, and see an accurate private card matching the salon's branding.

## Task 5: Pilot, regression checks, and release

**Files:** Update `README.md`, `.env.example`, and this plan's checkboxes. Create `docs/loyalty-pilot.md` with reproducible results and operating instructions.

- [ ] Map the reward to the exact existing standard-haircut treatment ID and record the extras policy. Review the design's explicit defaults with the owner as part of the plan review; do not silently change them in code.
- [ ] Run `npm test`, `npm run lint`, and `npm run build`. Database tests must use an isolated schema/test environment with mocked external sends. Report pre-existing failures separately; do not label unrelated failures as introduced by loyalty.
- [ ] Run the whole website journey with synthetic accounts on iPhone Safari and Android Chrome: scan the salon QR, join/log in, request a stamp, approve in Ahmad’s dashboard, five mixed-service visits, one free haircut, then a new paid visit. Verify returning login shows the same card, walk-ins, grouped bookings, copied salon QR codes, duplicate requests, offline/reconnection, delayed rewards, and staff corrections.
- [ ] Verify ordinary booking, cancellation, admin login, haircut reminders, consent, and unsubscribe still work. Check migration order and permissions on staging.
- [ ] Confirm production session-secret configuration, verification-email sender, public HTTPS domain, printed salon QR readability, persistent email-linked customer records, and dashboard approvals on both mobile browsers. No Apple/Google account setup or new wallet cron is required.
- [ ] Prepare the exact deployment and database migration for review, then release when authorized. Pilot with Ahmad before enabling public navigation/enrollment and printing the salon QR code. Confirm the deployment does not package unrelated unreviewed work.
- [ ] Document how Ahmad awards a stamp, groups services, redeems a reward, corrects a mistake, refreshes a card, and disables enrollment/mutations without erasing balances. Commit scoped documentation and final fixes.

**Done when:** The customer and staff website journeys pass on both mobile browsers and Ahmad can operate them independently.

## Order and dependencies

Build in order: membership/visit/request records → verified customer login → customer directory and request approvals → website card, salon QR, and requests → pilot. Existing Resend and database configuration are reused. Configure the customer email sender, session secret, and public HTTPS request page during execution; there are no Apple/Google issuer-account dependencies.

Optional later work: Apple/Google Wallet copies of the website card. Do not create their routes, tables, credentials, or jobs in this release.

The next implementation step is Task 1. Direct execution in this chat is a reasonable default; delegated execution is optional and requires the user's choice. The written plan should be reviewed before application changes begin.
