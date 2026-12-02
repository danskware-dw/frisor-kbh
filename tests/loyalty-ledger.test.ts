import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { loyaltyFixture } from "./helpers/loyalty";
import {
  recordVisit,
  voidVisit,
  attachBookings,
} from "../src/lib/loyalty/ledger";
import { getSummary } from "../src/lib/loyalty/queries";
import {
  submitVisitRequest,
  resolveVisitRequest,
} from "../src/lib/loyalty/requests";

const f = loyaltyFixture();
const paid = (overrides = {}) => ({
  memberId: f.memberId,
  requestId: randomUUID(),
  bookingIds: [],
  kind: "paid" as const,
  paidConfirmed: true,
  haircutConfirmed: true,
  ...overrides,
});
async function earn(n: number) {
  for (let i = 0; i < n; i++) await recordVisit(paid(), f.adminId);
}

test("five paid visits earn a haircut; redemption preserves surplus and earns no stamp", async () => {
  await earn(6);
  assert.equal((await getSummary(f.memberId)).availableRewards, 1);
  await recordVisit(
    paid({ kind: "reward", rewardTreatmentId: "test-cut" }),
    f.adminId,
  );
  assert.deepEqual(await getSummary(f.memberId), {
    memberId: f.memberId,
    stampBalance: 1,
    availableRewards: 0,
    progress: 1,
  });
});
test("unpaid, insufficient reward, future, and nonstandard reward visits are rejected", async () => {
  await assert.rejects(recordVisit(paid({ paidConfirmed: false }), f.adminId));
  await assert.rejects(
    recordVisit(
      paid({ kind: "reward", rewardTreatmentId: "test-cut" }),
      f.adminId,
    ),
  );
  await assert.rejects(
    recordVisit(paid({ happenedAt: "2099-01-01T10:00:00Z" }), f.adminId),
  );
  await earn(5);
  await assert.rejects(
    recordVisit(
      paid({ kind: "reward", rewardTreatmentId: "premium" }),
      f.adminId,
    ),
  );
  assert.equal((await getSummary(f.memberId)).stampBalance, 5);
});
test("concurrent retries award one stamp and changed replay payload is rejected", async () => {
  const input = paid();
  const results = await Promise.all([
    recordVisit(input, f.adminId),
    recordVisit(input, f.adminId),
  ]);
  assert.equal(results[0].visitId, results[1].visitId);
  assert.equal((await getSummary(f.memberId)).stampBalance, 1);
  await assert.rejects(
    recordVisit(
      { ...input, kind: "reward", rewardTreatmentId: "test-cut" },
      f.adminId,
    ),
  );
});
test("a haircut and beard represented by two bookings earn one visit; links prevent double counting", async () => {
  await f.booking("a");
  await f.booking("b");
  const v = await recordVisit(paid({ bookingIds: ["a", "b"] }), f.adminId);
  assert.equal(v.summary.stampBalance, 1);
  await assert.rejects(recordVisit(paid({ bookingIds: ["a"] }), f.adminId));
  assert.deepEqual(
    (await f.client.query("SELECT status FROM bookings")).rows.map(
      (r) => r.status,
    ),
    ["completed", "completed"],
  );
});
test("cross-customer, future and cancelled bookings cannot earn stamps", async () => {
  await f.booking("a");
  await f.client.query("UPDATE bookings SET date='2099-01-01' WHERE id='a'");
  await assert.rejects(recordVisit(paid({ bookingIds: ["a"] }), f.adminId));
  await f.client.query(
    "UPDATE bookings SET date='2020-01-01',status='cancelled' WHERE id='a'",
  );
  await assert.rejects(recordVisit(paid({ bookingIds: ["a"] }), f.adminId));
  await f.client.query(
    "INSERT INTO customers (id,name,email,phone) VALUES ('other','Other','other@example.invalid','99999999')",
  );
  await f.booking("b", "other");
  await assert.rejects(recordVisit(paid({ bookingIds: ["b"] }), f.adminId));
});
test("voiding a spent stamp is rejected; void redemption first and preserve audit records", async () => {
  const first = await recordVisit(paid(), f.adminId);
  await earn(4);
  const reward = await recordVisit(
    paid({ kind: "reward", rewardTreatmentId: "test-cut" }),
    f.adminId,
  );
  await assert.rejects(voidVisit(first.visitId, "Mistake", f.adminId));
  await voidVisit(reward.visitId, "Wrong reward", f.adminId);
  await voidVisit(first.visitId, "Duplicate visit", f.adminId);
  assert.equal((await getSummary(f.memberId)).stampBalance, 4);
  assert.equal(
    (await f.client.query("SELECT count(*)::int AS n FROM loyalty_visits"))
      .rows[0].n,
    6,
  );
});
test("inactive admins and managers cannot award or approve visits", async () => {
  await f.client.query("UPDATE admin_users SET role='manager' WHERE id=$1", [
    f.adminId,
  ]);
  await assert.rejects(recordVisit(paid(), f.adminId));
  await f.client.query(
    "UPDATE admin_users SET role='admin',is_active=false WHERE id=$1",
    [f.adminId],
  );
  await assert.rejects(recordVisit(paid(), f.adminId));
});
test("scans only create one pending request; approval updates the balance exactly once", async () => {
  const [a, b] = await Promise.all([
    submitVisitRequest(f.memberId, "stamp"),
    submitVisitRequest(f.memberId, "stamp"),
  ]);
  assert.equal(a.id, b.id);
  assert.equal((await getSummary(f.memberId)).stampBalance, 0);
  const results = await Promise.all([
    resolveVisitRequest(a.id, "approve", f.adminId, {
      bookingIds: [],
      paidConfirmed: true,
    }),
    resolveVisitRequest(a.id, "approve", f.adminId, {
      bookingIds: [],
      paidConfirmed: true,
    }),
  ]);
  assert.equal(results[0].visitId, results[1].visitId);
  assert.equal((await getSummary(f.memberId)).stampBalance, 1);
});
test("rejection and expiry award nothing; expired requests can be replaced", async () => {
  const a = await submitVisitRequest(f.memberId, "stamp");
  await resolveVisitRequest(a.id, "reject", f.adminId);
  await assert.rejects(
    resolveVisitRequest(a.id, "approve", f.adminId, {
      bookingIds: [],
      paidConfirmed: true,
    }),
  );
  const b = await submitVisitRequest(f.memberId, "stamp");
  await f.client.query(
    "UPDATE loyalty_requests SET expires_at=now()-interval '1 minute' WHERE id=$1",
    [b.id],
  );
  await assert.rejects(
    resolveVisitRequest(b.id, "approve", f.adminId, {
      bookingIds: [],
      paidConfirmed: true,
    }),
  );
  const c = await submitVisitRequest(f.memberId, "stamp");
  assert.notEqual(c.id, b.id);
  assert.equal((await getSummary(f.memberId)).stampBalance, 0);
});
test("approval and rejection races cannot both resolve a request", async () => {
  const r = await submitVisitRequest(f.memberId, "stamp");
  const results = await Promise.allSettled([
    resolveVisitRequest(r.id, "approve", f.adminId, {
      bookingIds: [],
      paidConfirmed: true,
    }),
    resolveVisitRequest(r.id, "reject", f.adminId),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
});
test("reward request checks both original entitlement and current balance", async () => {
  await assert.rejects(submitVisitRequest(f.memberId, "reward"));
  await earn(5);
  const r = await submitVisitRequest(f.memberId, "reward");
  await recordVisit(
    paid({ kind: "reward", rewardTreatmentId: "test-cut" }),
    f.adminId,
  );
  await assert.rejects(
    resolveVisitRequest(r.id, "approve", f.adminId, {
      bookingIds: [],
      paidConfirmed: false,
      rewardTreatmentId: "test-cut",
    }),
  );
});
test("a pending request can resolve against an existing visit without a duplicate stamp", async () => {
  const v = await recordVisit(paid(), f.adminId);
  const r = await submitVisitRequest(f.memberId, "stamp");
  await resolveVisitRequest(r.id, "approve", f.adminId, {
    bookingIds: [],
    paidConfirmed: true,
    existingVisitId: v.visitId,
  });
  assert.equal((await getSummary(f.memberId)).stampBalance, 1);
});
test("five new requests per hour are allowed, retries do not consume allowance", async () => {
  for (let i = 0; i < 5; i++) {
    const r = await submitVisitRequest(f.memberId, "stamp");
    assert.equal((await submitVisitRequest(f.memberId, "stamp")).id, r.id);
    await resolveVisitRequest(r.id, "reject", f.adminId);
  }
  await assert.rejects(submitVisitRequest(f.memberId, "stamp"));
});
test("attach an extra booking to the same visit without awarding again", async () => {
  const v = await recordVisit(paid(), f.adminId);
  await f.booking("a");
  await attachBookings(v.visitId, ["a"], f.adminId);
  await attachBookings(v.visitId, ["a"], f.adminId);
  assert.equal((await getSummary(f.memberId)).stampBalance, 1);
});
test("feature disable and inactive members prevent new visits", async () => {
  process.env.LOYALTY_ENABLED = "false";
  await assert.rejects(submitVisitRequest(f.memberId, "stamp"));
  await assert.rejects(recordVisit(paid(), f.adminId));
  process.env.LOYALTY_ENABLED = "true";
  await f.client.query("UPDATE loyalty_members SET active=false WHERE id=$1", [
    f.memberId,
  ]);
  await assert.rejects(submitVisitRequest(f.memberId, "stamp"));
});

test("correcting and reassigning a booking preserves its original visit link for audit", async () => {
  await f.booking("audit-booking");
  const old = await recordVisit(
    paid({ bookingIds: ["audit-booking"] }),
    f.adminId,
  );
  await voidVisit(old.visitId, "Wrong visit", f.adminId);
  await recordVisit(paid({ bookingIds: ["audit-booking"] }), f.adminId);
  const { rows } = await f.client.query(
    "SELECT visit_id,released_at FROM loyalty_visit_bookings WHERE booking_id='audit-booking'",
  );
  assert.equal(rows.length, 2);
  assert.ok(rows.find((r) => r.visit_id === old.visitId)?.released_at);
});

test('terminal request replay returns the same intent instead of creating another pending request',async()=>{
 const intent=randomUUID();const r=await submitVisitRequest(f.memberId,'stamp',intent);
 await resolveVisitRequest(r.id,'approve',f.adminId,{bookingIds:[],paidConfirmed:true});
 const retry=await submitVisitRequest(f.memberId,'stamp',intent);assert.equal(retry.id,r.id);assert.equal(retry.status,'approved');
 assert.equal((await f.client.query('SELECT count(*)::int AS n FROM loyalty_requests')).rows[0].n,1);
});
test('replaying approval with a booking attaches it to the existing visit and completes it once',async()=>{
 await f.booking('race-booking');const r=await submitVisitRequest(f.memberId,'stamp');
 const approved=await resolveVisitRequest(r.id,'approve',f.adminId,{bookingIds:[],paidConfirmed:true});
 await resolveVisitRequest(r.id,'approve',f.adminId,{bookingIds:['race-booking'],paidConfirmed:true});
 assert.equal((await f.client.query("SELECT status FROM bookings WHERE id='race-booking'")).rows[0].status,'completed');
 assert.equal((await f.client.query("SELECT visit_id FROM loyalty_visit_bookings WHERE booking_id='race-booking'")).rows[0].visit_id,approved.visitId);
 assert.equal((await getSummary(f.memberId)).stampBalance,1);
});
test('linked membership never credits a different customer record sharing the same email',async()=>{
 await f.client.query("INSERT INTO customers (id,name,email,phone) VALUES ('duplicate','Other Person','ali@example.invalid','9999')");await f.booking('duplicate-booking','duplicate');
 await assert.rejects(recordVisit(paid({bookingIds:['duplicate-booking']}),f.adminId));
});
test('an unlinked walk-in must resolve ambiguous customer identities before attaching bookings',async()=>{
 await f.client.query('UPDATE loyalty_members SET customer_id=NULL WHERE id=$1',[f.memberId]);
 await f.client.query("INSERT INTO customers (id,name,email,phone) VALUES ('duplicate','Other Person','ali@example.invalid','9999')");await f.booking('ambiguous-booking');
 await assert.rejects(recordVisit(paid({bookingIds:['ambiguous-booking']}),f.adminId));
});
test('reward booking must contain a haircut and cannot predate the earned reward',async()=>{
 await earn(5);await f.booking('old-cut');
 await assert.rejects(recordVisit(paid({kind:'reward',haircutConfirmed:true,rewardTreatmentId:'test-cut',bookingIds:['old-cut']}),f.adminId));
 await f.client.query("INSERT INTO treatments (id,category_id,name,duration_minutes,price) VALUES ('beard','klip','Beard',20,'100 kr')");await f.booking('beard-only');
 await f.client.query("UPDATE bookings SET treatment_id='beard' WHERE id='beard-only'");
 await assert.rejects(recordVisit(paid({kind:'reward',haircutConfirmed:true,rewardTreatmentId:'test-cut',bookingIds:['beard-only']}),f.adminId));
});
test('walk-in reward redemption requires explicit confirmation that the haircut was performed',async()=>{
 await earn(5);await assert.rejects(recordVisit(paid({kind:'reward',rewardTreatmentId:'test-cut',haircutConfirmed:false}),f.adminId));
});
