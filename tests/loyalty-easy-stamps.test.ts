import assert from "node:assert/strict";
import { test } from "node:test";
import { loyaltyFixture } from "./helpers/loyalty";
import {
  consumeMemberLink,
  requestMemberLink,
} from "../src/lib/loyalty/access";
import {
  ensureMember,
  cardLinkForBooking,
  adminCreateMember,
} from "../src/lib/loyalty/enroll";
import { sendVisitEmail, visitEmail } from "../src/lib/loyalty/notify";
import { recordVisit } from "../src/lib/loyalty/ledger";
import { listMembersForAdmin } from "../src/lib/loyalty/queries";
import type { SendEmailOptions } from "../src/lib/notifications/provider";
import { randomUUID } from "node:crypto";

const f = loyaltyFixture();
const tokenOf = (url: string) => new URL(url).searchParams.get("token")!;
const paid = () => ({
  memberId: f.memberId,
  requestId: randomUUID(),
  bookingIds: [],
  kind: "paid" as const,
  paidConfirmed: true,
});

test("booking gives existing members a card link but never signs up new people", async () => {
  const link = await cardLinkForBooking({
    customerName: "Ali",
    customerEmail: "ALI@example.invalid ",
    customerPhone: "1",
  });
  assert.ok(link?.includes("/kundeklub/bekraeft?token="));
  assert.ok(link?.includes("to=kort"));
  const none = await cardLinkForBooking({
    customerName: "Ny",
    customerEmail: "ny@example.invalid",
    customerPhone: "1",
  });
  assert.equal(none, undefined);
  const { rows } = await f.client.query(
    "SELECT count(*)::int AS n FROM loyalty_members",
  );
  assert.equal(rows[0].n, 1);
});

test("email card links work more than once, unlike 15-minute login links", async () => {
  const result = await ensureMember(
    { name: "Ali", email: "ali@example.invalid" },
    { create: false },
  );
  const token = tokenOf(result!.cardUrl);
  assert.equal((await consumeMemberLink(token)).memberId, f.memberId);
  assert.equal((await consumeMemberLink(token)).memberId, f.memberId);
  await f.client.query(
    "UPDATE loyalty_access_tokens SET expires_at=now()-interval '1 minute'",
  );
  await assert.rejects(consumeMemberLink(token));
});

test("card links do not use up the customer's own login-link allowance", async () => {
  for (let i = 0; i < 5; i++)
    await ensureMember(
      { name: "Ali", email: "ali@example.invalid" },
      { create: false },
    );
  const sent: SendEmailOptions[] = [];
  await requestMemberLink(
    { name: "Ali", email: "ali@example.invalid", phone: "" },
    "ip",
    async (m) => {
      sent.push(m);
    },
  );
  assert.equal(sent.length, 1);
});

test("login-link cleanup keeps unexpired 30-day card links", async () => {
  await ensureMember(
    { name: "Ali", email: "ali@example.invalid" },
    { create: false },
  );
  await f.client.query(
    "UPDATE loyalty_access_tokens SET created_at=now()-interval '5 days'",
  );
  await requestMemberLink(
    { name: "Bo", email: "bo@example.invalid", phone: "" },
    "ip",
    async () => {},
  );
  const { rows } = await f.client.query(
    "SELECT count(*)::int AS n FROM loyalty_access_tokens WHERE reusable",
  );
  assert.equal(rows[0].n, 1);
});

test("a stamp sends one progress email with a card link; voided visits send nothing", async () => {
  const { visitId } = await recordVisit(paid(), f.adminId);
  const sent: SendEmailOptions[] = [];
  assert.equal(
    await sendVisitEmail(visitId, async (m) => {
      sent.push(m);
    }),
    true,
  );
  assert.equal(sent[0].to, "ali@example.invalid");
  assert.match(sent[0].subject, /1 af 5 stempler/);
  assert.equal(sent[0].idempotencyKey, `loyalty-visit/${visitId}`);
  assert.match(sent[0].html, /kundeklub\/bekraeft\?token=/);
  await f.client.query(
    "UPDATE loyalty_visits SET voided_at=now(),voided_by=$1,void_reason='x'",
    [f.adminId],
  );
  assert.equal(
    await sendVisitEmail(visitId, async (m) => {
      sent.push(m);
    }),
    false,
  );
  assert.equal(sent.length, 1);
});

test("a failing email provider never throws from sendVisitEmail", async () => {
  const { visitId } = await recordVisit(paid(), f.adminId);
  assert.equal(
    await sendVisitEmail(visitId, async () => {
      throw new Error("down");
    }),
    false,
  );
});

test("email wording: progress, reward ready, and reward used", () => {
  const base = {
    name: "Ali Hassan",
    email: "a@x.dk",
    cardUrl: "https://x/k",
    visitId: "v",
  };
  assert.match(
    visitEmail({
      ...base,
      kind: "paid",
      stampBalance: 4,
      availableRewards: 0,
      progress: 4,
    }).text ?? "",
    /Kun ét besøg mere/,
  );
  assert.match(
    visitEmail({
      ...base,
      kind: "paid",
      stampBalance: 5,
      availableRewards: 1,
      progress: 0,
    }).subject,
    /gratis klipning er klar/,
  );
  assert.match(
    visitEmail({
      ...base,
      kind: "reward",
      stampBalance: 1,
      availableRewards: 0,
      progress: 1,
    }).subject,
    /gratis klipning er brugt/,
  );
});

test("Ahmad finds members by phone, ignoring spaces and +45", async () => {
  for (const q of ["12 34 56 78", "+45 12345678", "5678"]) {
    const { rows, total } = await listMembersForAdmin(
      { query: q, page: 1 },
      f.adminId,
    );
    assert.equal(total, 1, q);
    assert.equal(rows[0].phone, "12345678");
  }
  assert.equal(
    (await listMembersForAdmin({ query: "99999", page: 1 }, f.adminId)).total,
    0,
  );
  assert.equal(
    (await listMembersForAdmin({ query: "ali", page: 1 }, f.adminId)).total,
    1,
  );
});

test("Ahmad adds a walk-in once; a welcome email is sent; repeating returns the same member", async () => {
  const sent: SendEmailOptions[] = [];
  const deliver = async (m: SendEmailOptions) => {
    sent.push(m);
  };
  const first = await adminCreateMember(
    { name: "Bo Jensen", email: " Bo@Example.invalid", phone: "87654321" },
    f.adminId,
    deliver,
  );
  assert.equal(first.created, true);
  const again = await adminCreateMember(
    { name: "Bo Jensen", email: "bo@example.invalid", phone: "" },
    f.adminId,
    deliver,
  );
  assert.equal(again.memberId, first.memberId);
  assert.equal(again.created, false);
  assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /Velkommen/);
  await assert.rejects(
    adminCreateMember(
      { name: "", email: "x@example.invalid" },
      f.adminId,
      deliver,
    ),
  );
  await assert.rejects(
    adminCreateMember(
      { name: "X", email: "x@example.invalid" },
      randomUUID(),
      deliver,
    ),
  );
});

test("receipt retry preserves the exact payload after an ambiguous failure and a balance change", async () => {
  const { visitId } = await recordVisit(paid(), f.adminId);
  const sent: SendEmailOptions[] = [];
  assert.equal(
    await sendVisitEmail(visitId, async (m) => {
      sent.push(m);
      throw new Error("response lost");
    }),
    false,
  );
  await recordVisit(paid(), f.adminId);
  assert.equal(
    await sendVisitEmail(visitId, async (m) => {
      sent.push(m);
    }),
    true,
  );
  assert.deepEqual(sent[1], sent[0]);
  await sendVisitEmail(visitId, async (m) => {
    sent.push(m);
  });
  assert.equal(sent.length, 2, "successful receipt is not sent again");
});

test("concurrent receipt sends share a payload and one card token", async () => {
  const { visitId } = await recordVisit(paid(), f.adminId);
  const sent: SendEmailOptions[] = [];
  await Promise.all([
    sendVisitEmail(visitId, async (m) => {
      sent.push(m);
    }),
    sendVisitEmail(visitId, async (m) => {
      sent.push(m);
    }),
  ]);
  assert.ok(sent.length >= 1);
  for (const mail of sent) assert.deepEqual(mail, sent[0]);
  const {
    rows: [r],
  } = await f.client.query(
    "SELECT count(*)::int AS n FROM loyalty_access_tokens WHERE reusable",
  );
  assert.equal(r.n, 1);
});

test("ambiguous receipt attempts never resend past the provider deduplication window", async () => {
  const { visitId } = await recordVisit(paid(), f.adminId);
  await sendVisitEmail(visitId, async () => {
    throw new Error("response lost");
  });
  await f.client.query(
    "UPDATE loyalty_visits SET receipt_prepared_at=now()-interval '24 hours' WHERE id=$1",
    [visitId],
  );
  let calls = 0;
  assert.equal(
    await sendVisitEmail(visitId, async () => {
      calls++;
    }),
    false,
  );
  assert.equal(calls, 0);
});

test("admin history never serializes saved email login links to the browser", async () => {
  const { getMemberDetail } = await import("../src/lib/loyalty/queries");
  const { visitId } = await recordVisit(paid(), f.adminId);
  await sendVisitEmail(visitId, async () => {});
  const history = await getMemberDetail(f.memberId, f.adminId);
  assert.equal("receipt_payload" in history.visits[0], false);
});
