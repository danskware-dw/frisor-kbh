import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { requireLoyalty, sessionSecret } from "./config";
import { authorizeActor, lockMember, transaction, validId } from "./database";
import { recordVisitInTransaction } from "./ledger";
import { getSummary } from "./queries";
import { LoyaltyError, type LoyaltySummary } from "./types";

export const QR_STAMP_TTL_SECONDS = 5 * 60;

const tokenClaimsSchema = z.object({
  id: z.uuid(),
  actorId: z.uuid(),
  exp: z.number().int().positive(),
  purpose: z.literal("qr-stamp"),
});

export function createStampQrToken(
  actorId: string,
  ttlSeconds = QR_STAMP_TTL_SECONDS,
): { token: string; tokenId: string; expiresAt: string } {
  requireLoyalty();
  validId(actorId);
  const tokenId = randomUUID();
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const value = Buffer.from(
    JSON.stringify({ id: tokenId, actorId, exp, purpose: "qr-stamp" }),
  ).toString("base64url");
  const signature = createHmac("sha256", sessionSecret())
    .update(value)
    .digest("base64url");
  return {
    token: `${value}.${signature}`,
    tokenId,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifyStampQrToken(token: string): {
  tokenId: string;
  actorId: string;
  exp: number;
} {
  requireLoyalty();
  if (typeof token !== "string" || !token || token.length > 1000)
    throw new LoyaltyError("QR-koden er ugyldig. Bed Ahmad om en ny.", 400);
  const [value, signature, ...extra] = token.split(".");
  if (!value || !signature || extra.length)
    throw new LoyaltyError("QR-koden er ugyldig. Bed Ahmad om en ny.", 400);
  const expected = createHmac("sha256", sessionSecret()).update(value).digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(expected, actual))
    throw new LoyaltyError("QR-koden er ugyldig. Bed Ahmad om en ny.", 400);
  let claims;
  try {
    claims = tokenClaimsSchema.parse(
      JSON.parse(Buffer.from(value, "base64url").toString()),
    );
  } catch {
    throw new LoyaltyError("QR-koden er ugyldig. Bed Ahmad om en ny.", 400);
  }
  if (claims.exp <= Date.now() / 1000)
    throw new LoyaltyError("QR-koden er udløbet. Bed Ahmad om en ny.", 410);
  return { tokenId: claims.id, actorId: claims.actorId, exp: claims.exp };
}

/**
 * Customer scans Ahmad's live one-time QR code at the counter.
 * Awards one paid stamp immediately and atomically; the same token can never
 * be claimed by another customer or award more than one stamp.
 */
export async function claimStampQrToken(
  token: string,
  memberId: string,
): Promise<{
  visitId: string;
  summary: LoyaltySummary;
  alreadyClaimed: boolean;
}> {
  const { tokenId, actorId } = verifyStampQrToken(token);
  validId(memberId);
  return transaction(async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "loyalty-qr-stamp:" + tokenId,
    ]);
    await authorizeActor(tx, actorId);
    const member = await lockMember(tx, memberId);
    const {
      rows: [existing],
    } = await tx.query(
      "SELECT id, member_id, voided_at FROM loyalty_visits WHERE request_id=$1",
      [tokenId],
    );
    if (existing) {
      if (existing.member_id === member.id && !existing.voided_at) {
        return {
          visitId: existing.id,
          summary: await getSummary(member.id, tx),
          alreadyClaimed: true,
        };
      }
      throw new LoyaltyError(
        "Denne QR-kode er allerede brugt. Bed Ahmad om en ny.",
        409,
      );
    }
    await tx.query(
      "UPDATE loyalty_requests SET status='expired',resolved_at=now() WHERE member_id=$1 AND status='pending' AND expires_at<=now()",
      [member.id],
    );
    const {
      rows: [pending],
    } = await tx.query(
      "SELECT id FROM loyalty_requests WHERE member_id=$1 AND status='pending' AND kind='stamp' FOR UPDATE",
      [member.id],
    );
    const visit = await recordVisitInTransaction(
      tx,
      {
        memberId: member.id,
        requestId: tokenId,
        bookingIds: [],
        kind: "paid",
        paidConfirmed: true,
      },
      actorId,
      member,
    );
    if (pending) {
      await tx.query(
        "UPDATE loyalty_requests SET status='approved',resolved_at=now(),resolved_by=$2,visit_id=$3 WHERE id=$1",
        [pending.id, actorId, visit.visitId],
      );
    }
    return {
      visitId: visit.visitId,
      summary: visit.summary,
      alreadyClaimed: false,
    };
  });
}

export async function getStampQrStatus(
  tokenId: string,
  actorId: string,
): Promise<
  | { claimed: false }
  | { claimed: true; memberName: string; summary: LoyaltySummary }
> {
  requireLoyalty();
  validId(tokenId);
  validId(actorId);
  return transaction(async (tx) => {
    await authorizeActor(tx, actorId);
    const {
      rows: [row],
    } = await tx.query(
      "SELECT v.member_id, m.name FROM loyalty_visits v JOIN loyalty_members m ON m.id=v.member_id WHERE v.request_id=$1 AND v.voided_at IS NULL",
      [tokenId],
    );
    if (!row) return { claimed: false };
    return {
      claimed: true,
      memberName: row.name,
      summary: await getSummary(row.member_id, tx),
    };
  });
}
