import { createHash } from "node:crypto";
import { transaction, authorizeActor, lockMember } from "./database";
import { recordVisitInTransaction, requireUnambiguousVisit } from "./ledger";
import { getSummary } from "./queries";
import { LoyaltyError, type LoyaltySummary } from "./types";

/**
 * Stable visit request ID for a booking, so a retried tap never awards twice.
 * Formatted as an RFC 9562 version-8 UUID.
 */
export function bookingRequestId(bookingId: string) {
  const h = createHash("sha256")
    .update("loyalty-booking:" + bookingId)
    .digest("hex");
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Active member for a booking's customer, using the same identity rule as the booking page. */
export const bookingMemberSql = `SELECT m.id FROM bookings b JOIN customers c ON c.id=b.customer_id JOIN loyalty_members m ON m.active=true AND (m.customer_id=c.id OR (m.customer_id IS NULL AND m.email=lower(trim(c.email)) AND (SELECT count(*) FROM customers c2 WHERE lower(trim(c2.email))=lower(trim(c.email)))=1)) WHERE b.id=$1`;

/**
 * Ahmad confirms a booked visit was paid: complete it and award one stamp in a
 * single step. A pending stamp request from the same member is approved with
 * this visit instead of leaving a second request to approve later.
 */
export async function stampBooking(
  bookingId: string,
  actorId: string,
): Promise<{
  visitId: string;
  summary: LoyaltySummary;
  alreadyStamped: boolean;
  closedRequest: boolean;
}> {
  if (
    typeof bookingId !== "string" ||
    !/^[a-zA-Z0-9_-]{1,100}$/.test(bookingId)
  )
    throw new LoyaltyError("Ugyldig booking.");
  return transaction(async (tx) => {
    await authorizeActor(tx, actorId);
    const {
      rows: [found],
    } = await tx.query(bookingMemberSql, [bookingId]);
    if (!found)
      throw new LoyaltyError("Kunden er ikke medlem af kundeklubben.", 404);
    const member = await lockMember(tx, found.id);
    const {
      rows: [link],
    } = await tx.query(
      "SELECT visit_id FROM loyalty_visit_bookings WHERE booking_id=$1 AND released_at IS NULL",
      [bookingId],
    );
    if (link)
      return {
        visitId: link.visit_id,
        summary: await getSummary(member.id, tx),
        alreadyStamped: true,
        closedRequest: false,
      };
    await requireUnambiguousVisit(tx, member.id, [bookingId]);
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
        requestId: pending?.id ?? bookingRequestId(bookingId),
        bookingIds: [bookingId],
        kind: "paid",
        paidConfirmed: true,
      },
      actorId,
      member,
    );
    if (pending)
      await tx.query(
        "UPDATE loyalty_requests SET status='approved',resolved_at=now(),resolved_by=$2,visit_id=$3 WHERE id=$1",
        [pending.id, actorId, visit.visitId],
      );
    return {
      visitId: visit.visitId,
      summary: visit.summary,
      alreadyStamped: false,
      closedRequest: Boolean(pending),
    };
  });
}
