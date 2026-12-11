import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { loyaltyFixture } from "./helpers/loyalty";
import {
  claimStampQrToken,
  createStampQrToken,
  getStampQrStatus,
} from "../src/lib/loyalty/qr-stamp";
import { submitVisitRequest } from "../src/lib/loyalty/requests";

const fix = loyaltyFixture();

test("one-time QR awards a stamp immediately, reports status, and is idempotent for the same member", async () => {
  const { token, tokenId } = createStampQrToken(fix.adminId);
  const before = await getStampQrStatus(tokenId, fix.adminId);
  assert.equal(before.claimed, false);

  const first = await claimStampQrToken(token, fix.memberId);
  assert.equal(first.alreadyClaimed, false);
  assert.equal(first.summary.stampBalance, 1);
  assert.equal(first.summary.progress, 1);

  const after = await getStampQrStatus(tokenId, fix.adminId);
  assert.equal(after.claimed, true);
  if (after.claimed) {
    assert.equal(after.memberName, "Ali");
    assert.equal(after.summary.stampBalance, 1);
  }

  const replay = await claimStampQrToken(token, fix.memberId);
  assert.equal(replay.alreadyClaimed, true);
  assert.equal(replay.visitId, first.visitId);
  assert.equal(replay.summary.stampBalance, 1);
});

test("another member cannot reuse a claimed one-time QR token, even concurrently", async () => {
  const secondMemberId = randomUUID();
  await fix.client.query(
    "INSERT INTO loyalty_members (id,name,email,phone) VALUES ($1,'Omar','omar@example.invalid','87654321')",
    [secondMemberId],
  );
  const { token } = createStampQrToken(fix.adminId);
  const results = await Promise.allSettled([
    claimStampQrToken(token, fix.memberId),
    claimStampQrToken(token, secondMemberId),
  ]);
  const fulfilled = results.filter((r) => r.status === "fulfilled");
  const rejected = results.filter((r) => r.status === "rejected");
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
});

test("expired and tampered QR tokens are rejected", async () => {
  const expired = createStampQrToken(fix.adminId, -10);
  await assert.rejects(
    () => claimStampQrToken(expired.token, fix.memberId),
    (err: { status?: number }) => err.status === 410,
  );
  const valid = createStampQrToken(fix.adminId);
  await assert.rejects(
    () => claimStampQrToken(valid.token + "x", fix.memberId),
    (err: { status?: number }) => err.status === 400,
  );
});

test("claiming a one-time QR token approves any pending stamp request without double stamping", async () => {
  const pending = await submitVisitRequest(fix.memberId, "stamp");
  const { token } = createStampQrToken(fix.adminId);
  const claimed = await claimStampQrToken(token, fix.memberId);
  assert.equal(claimed.summary.stampBalance, 1);
  const {
    rows: [req],
  } = await fix.client.query(
    "SELECT status, visit_id FROM loyalty_requests WHERE id=$1",
    [pending.id],
  );
  assert.equal(req.status, "approved");
  assert.equal(req.visit_id, claimed.visitId);
});
