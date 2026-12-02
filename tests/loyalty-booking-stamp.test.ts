import assert from "node:assert/strict";
import { test } from "node:test";
import { loyaltyFixture } from "./helpers/loyalty";
import {
  stampBooking,
  bookingRequestId,
} from "../src/lib/loyalty/booking-stamp";
import { voidVisit } from "../src/lib/loyalty/ledger";
import { getSummary, getCard } from "../src/lib/loyalty/queries";
import { submitVisitRequest } from "../src/lib/loyalty/requests";

const f = loyaltyFixture();

test("booking request IDs are stable valid UUIDs", () => {
  const id = bookingRequestId("abc");
  assert.equal(id, bookingRequestId("abc"));
  assert.notEqual(id, bookingRequestId("abd"));
  assert.match(
    id,
    /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
});

test("stamping a booking completes it and awards exactly one stamp on retry", async () => {
  await f.booking("b1");
  const first = await stampBooking("b1", f.adminId);
  assert.equal(first.alreadyStamped, false);
  assert.equal(first.summary.stampBalance, 1);
  const again = await stampBooking("b1", f.adminId);
  assert.equal(again.alreadyStamped, true);
  assert.equal((await getSummary(f.memberId)).stampBalance, 1);
  const { rows } = await f.client.query(
    "SELECT status FROM bookings WHERE id='b1'",
  );
  assert.equal(rows[0].status, "completed");
});

test("concurrent taps on the same booking award one stamp", async () => {
  await f.booking("b1");
  await Promise.allSettled([
    stampBooking("b1", f.adminId),
    stampBooking("b1", f.adminId),
  ]);
  assert.equal((await getSummary(f.memberId)).stampBalance, 1);
});

test("a pending stamp request is approved by the booking stamp instead of awarding twice", async () => {
  await f.booking("b1");
  const request = await submitVisitRequest(f.memberId, "stamp");
  const result = await stampBooking("b1", f.adminId);
  assert.equal(result.closedRequest, true);
  const { rows } = await f.client.query(
    "SELECT status,visit_id FROM loyalty_requests WHERE id=$1",
    [request.id],
  );
  assert.equal(rows[0].status, "approved");
  assert.ok(rows[0].visit_id);
  assert.equal((await getSummary(f.memberId)).stampBalance, 1);
});

test("non-members, other customers' bookings, and future bookings are refused", async () => {
  await f.client.query(
    "INSERT INTO customers (id,name,email,phone) VALUES ('other','Bo','bo@example.invalid','1')",
  );
  await f.booking("b-other", "other");
  await assert.rejects(stampBooking("b-other", f.adminId), /ikke medlem/);
  await f.client.query(
    "INSERT INTO bookings (id,treatment_id,treatment_name,employee_id,employee_name,customer_id,date,time,duration_minutes) VALUES ('future','test-cut','Herreklip','barber','Ahmad','customer','2099-01-01','10:00',30)",
  );
  await assert.rejects(stampBooking("future", f.adminId));
  assert.equal((await getSummary(f.memberId)).stampBalance, 0);
});

test("a voided booking stamp is not silently re-awarded", async () => {
  await f.booking("b1");
  await stampBooking("b1", f.adminId);
  const {
    rows: [v],
  } = await f.client.query("SELECT id FROM loyalty_visits");
  await voidVisit(v.id, "Fejl", f.adminId);
  await assert.rejects(stampBooking("b1", f.adminId));
  assert.equal((await getSummary(f.memberId)).stampBalance, 0);
});

test("the card hides a resolved request after 24 hours but keeps pending ones", async () => {
  await submitVisitRequest(f.memberId, "stamp");
  assert.equal((await getCard(f.memberId)).request?.status, "pending");
  await f.client.query(
    "UPDATE loyalty_requests SET status='rejected',resolved_at=now()-interval '2 hours'",
  );
  assert.equal((await getCard(f.memberId)).request?.status, "rejected");
  await f.client.query(
    "UPDATE loyalty_requests SET resolved_at=now()-interval '25 hours'",
  );
  assert.equal((await getCard(f.memberId)).request, null);
});

test("QR approval before the booking shortcut cannot award a second stamp", async () => {
  const { resolveVisitRequest } = await import("../src/lib/loyalty/requests");
  await f.booking("b1");
  const r = await submitVisitRequest(f.memberId, "stamp");
  await resolveVisitRequest(r.id, "approve", f.adminId, {
    bookingIds: [],
    paidConfirmed: true,
  });
  await assert.rejects(stampBooking("b1", f.adminId), /kundekort/);
  assert.equal((await getSummary(f.memberId)).stampBalance, 1);
});

test("two service bookings need explicit grouping, including concurrent shortcuts", async () => {
  await f.booking("haircut");
  await f.booking("beard");
  await f.client.query(
    "UPDATE bookings SET time='10:30',treatment_name='Skæg' WHERE id='beard'",
  );
  const result = await Promise.allSettled([
    stampBooking("haircut", f.adminId),
    stampBooking("beard", f.adminId),
  ]);
  assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await getSummary(f.memberId)).stampBalance, 1);
});

test("concurrent QR approval and booking shortcut award at most one stamp", async () => {
  const { resolveVisitRequest } = await import("../src/lib/loyalty/requests");
  await f.booking("b1");
  const r = await submitVisitRequest(f.memberId, "stamp");
  await Promise.allSettled([
    resolveVisitRequest(r.id, "approve", f.adminId, {
      bookingIds: [],
      paidConfirmed: true,
    }),
    stampBooking("b1", f.adminId),
  ]);
  assert.equal((await getSummary(f.memberId)).stampBalance, 1);
});

test("a scan after booking approval must link the existing visit or confirm a separate visit", async () => {
  const { resolveVisitRequest } = await import("../src/lib/loyalty/requests");
  await f.booking("b1");
  const first = await stampBooking("b1", f.adminId);
  const r = await submitVisitRequest(f.memberId, "stamp");
  await assert.rejects(
    resolveVisitRequest(r.id, "approve", f.adminId, {
      bookingIds: [],
      paidConfirmed: true,
    }),
    /kundekort/,
  );
  await resolveVisitRequest(r.id, "approve", f.adminId, {
    bookingIds: [],
    paidConfirmed: true,
    existingVisitId: first.visitId,
  });
  assert.equal((await getSummary(f.memberId)).stampBalance, 1);
});

test("staff can group the second service onto the first visit without another stamp", async () => {
  const { attachBookings } = await import("../src/lib/loyalty/ledger");
  await f.booking("haircut");
  await f.booking("beard");
  const first = await stampBooking("haircut", f.adminId);
  await assert.rejects(stampBooking("beard", f.adminId));
  await attachBookings(first.visitId, ["beard"], f.adminId);
  assert.equal((await stampBooking("beard", f.adminId)).alreadyStamped, true);
  assert.equal((await getSummary(f.memberId)).stampBalance, 1);
  const {
    rows: [r],
  } = await f.client.query(
    "SELECT count(*)::int AS n FROM bookings WHERE status='completed'",
  );
  assert.equal(r.n, 2);
});

test("staff can explicitly confirm a genuine second visit on the customer card", async () => {
  const { resolveVisitRequest } = await import("../src/lib/loyalty/requests");
  await f.booking("b1");
  await stampBooking("b1", f.adminId);
  const r = await submitVisitRequest(f.memberId, "stamp");
  await resolveVisitRequest(r.id, "approve", f.adminId, {
    bookingIds: [],
    paidConfirmed: true,
    separateVisitConfirmed: true,
  });
  assert.equal((await getSummary(f.memberId)).stampBalance, 2);
});
