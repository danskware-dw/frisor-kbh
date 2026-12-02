import { randomUUID } from "node:crypto";
import { transaction, lockMember, authorizeActor, validId } from "./database";
import { getSummary, requestColumns } from "./queries";
import {
  recordVisitInTransaction,
  linkBookings,
  requireUnambiguousVisit,
} from "./ledger";
import { LoyaltyError, type LoyaltyRequest, type VisitDetails } from "./types";
export async function submitVisitRequest(
  memberId: string,
  kind: "stamp" | "reward",
  intentId: string = randomUUID(),
): Promise<LoyaltyRequest> {
  if (!["stamp", "reward"].includes(kind))
    throw new LoyaltyError("Vælg stempel eller belønning.");
  validId(intentId);
  return transaction(async (tx) => {
    await lockMember(tx, memberId);
    const {
      rows: [replay],
    } = await tx.query<LoyaltyRequest>(
      `SELECT ${requestColumns} FROM loyalty_requests WHERE member_id=$1 AND intent_id=$2`,
      [memberId, intentId],
    );
    if (replay) {
      if (replay.kind !== kind)
        throw new LoyaltyError(
          "Anmodningen er allerede sendt med en anden type.",
          409,
        );
      return replay;
    }
    await tx.query(
      "UPDATE loyalty_requests SET status='expired',resolved_at=now() WHERE member_id=$1 AND status='pending' AND expires_at<=now()",
      [memberId],
    );
    const {
      rows: [pending],
    } = await tx.query<LoyaltyRequest>(
      `SELECT ${requestColumns} FROM loyalty_requests WHERE member_id=$1 AND status='pending'`,
      [memberId],
    );
    if (pending) return pending;
    const {
      rows: [count],
    } = await tx.query(
      "SELECT count(*)::int AS n FROM loyalty_requests WHERE member_id=$1 AND submitted_at>now()-interval '1 hour'",
      [memberId],
    );
    if (count.n >= 5)
      throw new LoyaltyError(
        "Du har sendt flere anmodninger. Prøv igen om en time eller tal med Ahmad.",
        429,
      );
    if (
      kind === "reward" &&
      (await getSummary(memberId, tx)).availableRewards < 1
    )
      throw new LoyaltyError("Du har endnu ikke en gratis klipning.", 409);
    const {
      rows: [r],
    } = await tx.query<LoyaltyRequest>(
      `INSERT INTO loyalty_requests (member_id,kind,intent_id,expires_at) VALUES ($1,$2,$3,now()+interval '2 hours') RETURNING ${requestColumns}`,
      [memberId, kind, intentId],
    );
    return r;
  });
}
export async function resolveVisitRequest(
  requestId: string,
  decision: "approve" | "reject",
  actorId: string,
  details?: VisitDetails,
): Promise<LoyaltyRequest> {
  validId(requestId);
  if (!["approve", "reject"].includes(decision))
    throw new LoyaltyError("Ugyldigt valg.");
  return transaction(async (tx) => {
    await authorizeActor(tx, actorId);
    const {
      rows: [lookup],
    } = await tx.query("SELECT member_id FROM loyalty_requests WHERE id=$1", [
      requestId,
    ]);
    if (!lookup) throw new LoyaltyError("Anmodningen blev ikke fundet.", 404);
    const member = await lockMember(tx, lookup.member_id);
    const {
      rows: [r],
    } = await tx.query<LoyaltyRequest>(
      `SELECT ${requestColumns} FROM loyalty_requests WHERE id=$1 FOR UPDATE`,
      [requestId],
    );
    if (r.status !== "pending") {
      if (r.status === (decision === "approve" ? "approved" : "rejected")) {
        if (decision === "approve" && r.visitId && details?.bookingIds.length) {
          const {
            rows: [visit],
          } = await tx.query(
            "SELECT voided_at,kind FROM loyalty_visits WHERE id=$1",
            [r.visitId],
          );
          if (visit?.voided_at)
            throw new LoyaltyError("Besøget er annulleret.", 409);
          if (visit?.kind === "reward")
            throw new LoyaltyError(
              "Tilføj ikke bookinger til en indløst belønning. Ret besøget først.",
              409,
            );
          await linkBookings(tx, member, r.visitId, details.bookingIds);
        }
        return r;
      }
      throw new LoyaltyError(
        "Anmodningen er udløbet eller allerede behandlet.",
        409,
      );
    }
    let visitId: string | null = null;
    if (decision === "approve") {
      if (!details) throw new LoyaltyError("Bekræft besøget først.");
      if (details.existingVisitId) {
        validId(details.existingVisitId);
        const {
          rows: [v],
        } = await tx.query(
          "SELECT member_id,kind,voided_at FROM loyalty_visits WHERE id=$1",
          [details.existingVisitId],
        );
        if (
          !v ||
          v.member_id !== member.id ||
          v.kind !== (r.kind === "stamp" ? "paid" : "reward") ||
          v.voided_at
        )
          throw new LoyaltyError("Vælg et gyldigt besøg for denne kunde.", 409);
        visitId = details.existingVisitId;
      } else {
        if (r.kind === "stamp" && !details.separateVisitConfirmed)
          await requireUnambiguousVisit(tx, member.id, details.bookingIds);
        const v = await recordVisitInTransaction(
          tx,
          {
            memberId: member.id,
            requestId: r.id,
            bookingIds: details.bookingIds,
            kind: r.kind === "stamp" ? "paid" : "reward",
            paidConfirmed: details.paidConfirmed,
            haircutConfirmed: details.haircutConfirmed,
            rewardTreatmentId: details.rewardTreatmentId,
          },
          actorId,
          member,
        );
        visitId = v.visitId;
      }
    }
    const {
      rows: [resolved],
    } = await tx.query<LoyaltyRequest>(
      `UPDATE loyalty_requests SET status=$2,resolved_at=now(),resolved_by=$3,visit_id=$4 WHERE id=$1 RETURNING ${requestColumns}`,
      [
        requestId,
        decision === "approve" ? "approved" : "rejected",
        actorId,
        visitId,
      ],
    );
    return resolved;
  });
}
