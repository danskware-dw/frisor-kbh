import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  transaction,
  authorizeActor,
  lockMember,
  validId,
  type Connection,
} from "./database";
import { getSummary } from "./queries";
import { rewardTreatmentId } from "./config";
import { LoyaltyError, type VisitInput, type MemberRow } from "./types";
const visitSchema = z.object({
  memberId: z.uuid(),
  requestId: z.uuid(),
  bookingIds: z.array(z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/)).max(20),
  kind: z.enum(["paid", "reward"]),
  paidConfirmed: z.boolean(),
  haircutConfirmed: z.boolean().optional(),
  rewardTreatmentId: z.string().optional(),
  happenedAt: z.iso.datetime().optional(),
});
export async function linkBookings(
  tx: Connection,
  member: MemberRow,
  visitId: string,
  bookingIds: string[],
) {
  const ids = [...new Set(bookingIds)].sort();
  if (!ids.length) return;
  if (!member.customer_id) {
    await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "customer:" + member.email,
    ]);
    const { rows: matches } = await tx.query(
      "SELECT id FROM customers WHERE lower(trim(email))=$1",
      [member.email],
    );
    if (matches.length !== 1)
      throw new LoyaltyError(
        "Kundens bookinger kan ikke forbindes entydigt. Kontakt salonen.",
        409,
      );
    member.customer_id = matches[0].id;
    await tx.query("UPDATE loyalty_members SET customer_id=$2 WHERE id=$1", [
      member.id,
      member.customer_id,
    ]);
  }
  const { rows } = await tx.query(
    `SELECT b.id,b.status,b.customer_id,b.date,(b.date::date+b.time::time+b.duration_minutes*interval '1 minute'<=now() AT TIME ZONE 'Europe/Copenhagen') AS ended FROM bookings b JOIN customers c ON c.id=b.customer_id WHERE b.id=ANY($1::text[]) ORDER BY b.id FOR UPDATE OF b`,
    [ids],
  );
  if (
    rows.length !== ids.length ||
    rows.some(
      (b) =>
        b.customer_id !== member.customer_id ||
        !b.ended ||
        !["confirmed", "completed"].includes(b.status),
    )
  )
    throw new LoyaltyError("Vælg kun kundens gennemførte besøg.", 409);
  if (new Set(rows.map((b) => b.date)).size > 1)
    throw new LoyaltyError("Vælg kun bookinger fra samme besøg og dato.", 409);
  for (const id of ids) {
    const {
      rows: [link],
    } = await tx.query(
      "SELECT visit_id,released_at FROM loyalty_visit_bookings WHERE booking_id=$1 AND released_at IS NULL",
      [id],
    );
    if (link && !link.released_at && link.visit_id !== visitId)
      throw new LoyaltyError(
        "Bookingen har allerede et stempel. Knyt anmodningen til det eksisterende besøg.",
        409,
      );
    if (!link)
      await tx.query(
        "INSERT INTO loyalty_visit_bookings (booking_id,visit_id) VALUES ($1,$2)",
        [id, visitId],
      );
  }
  await tx.query(
    "UPDATE bookings SET status='completed' WHERE id=ANY($1::text[])",
    [ids],
  );
}
/** Shortcuts must not guess whether another service belongs to an existing visit.
 * Call while holding the member lock; the detail screen handles explicit grouping.
 */
export async function requireUnambiguousVisit(
  tx: Connection,
  memberId: string,
  bookingIds: string[] = [],
) {
  const { rows } = await tx.query(
    `SELECT v.id FROM loyalty_visits v WHERE v.member_id=$1 AND v.voided_at IS NULL AND (
      (v.created_at AT TIME ZONE 'Europe/Copenhagen')::date = (now() AT TIME ZONE 'Europe/Copenhagen')::date
      OR (v.happened_at AT TIME ZONE 'Europe/Copenhagen')::date = (now() AT TIME ZONE 'Europe/Copenhagen')::date
      OR (v.happened_at AT TIME ZONE 'Europe/Copenhagen')::date::text IN (SELECT date FROM bookings WHERE id=ANY($2::text[]))
      OR EXISTS (
        SELECT 1 FROM loyalty_visit_bookings l JOIN bookings b ON b.id=l.booking_id
        WHERE l.visit_id=v.id AND l.released_at IS NULL
        AND b.date IN (SELECT date FROM bookings WHERE id=ANY($2::text[]))
      )
    ) LIMIT 1`,
    [memberId, bookingIds],
  );
  if (rows.length)
    throw new LoyaltyError(
      "Kunden har allerede et registreret besøg. Åbn kundekortet og knyt behandlingerne til samme besøg, eller bekræft et nyt, separat besøg.",
      409,
    );
}
/** Caller must already hold the member lock and have authorized the admin in this transaction. */
export async function recordVisitInTransaction(
  tx: Connection,
  input: VisitInput,
  actorId: string,
  member: MemberRow,
) {
  const parsed = visitSchema.safeParse(input);
  if (!parsed.success) throw new LoyaltyError("Besøget er ugyldigt.");
  input = parsed.data;
  if (input.memberId !== member.id)
    throw new LoyaltyError("Forkert kunde.", 403);
  const {
    rows: [existing],
  } = await tx.query(
    "SELECT id,member_id,kind,voided_at FROM loyalty_visits WHERE request_id=$1",
    [input.requestId],
  );
  if (existing) {
    if (
      existing.member_id !== member.id ||
      existing.kind !== input.kind ||
      existing.voided_at
    )
      throw new LoyaltyError("Besøget er allerede behandlet.", 409);
    return {
      visitId: existing.id,
      summary: await getSummary(member.id, tx),
      replayed: true,
    };
  }
  if (input.happenedAt && new Date(input.happenedAt).getTime() > Date.now())
    throw new LoyaltyError("Besøget kan ikke ligge i fremtiden.");
  if (input.kind === "paid" && !input.paidConfirmed)
    throw new LoyaltyError("Bekræft, at kunden har betalt for besøget.");
  if (input.kind === "reward") {
    if (!input.haircutConfirmed)
      throw new LoyaltyError(
        "Bekræft, at kunden har fået den gratis standardklipning.",
      );
    if (input.rewardTreatmentId !== rewardTreatmentId())
      throw new LoyaltyError(
        "Belønningen gælder kun den valgte standardklipning.",
      );
    const { rows } = await tx.query(
      "SELECT id FROM treatments WHERE id=$1 AND active=true AND category_id='klip'",
      [input.rewardTreatmentId],
    );
    if (!rows.length)
      throw new LoyaltyError("Belønningen er ikke tilgængelig.", 409);
    if ((await getSummary(member.id, tx)).availableRewards < 1)
      throw new LoyaltyError("Kunden har endnu ikke en gratis klipning.", 409);
    let cutoff = input.happenedAt ? new Date(input.happenedAt) : new Date();
    if (input.bookingIds.length) {
      const { rows: cuts } = await tx.query(
        "SELECT ((date::date+time::time) AT TIME ZONE 'Europe/Copenhagen') AS started FROM bookings WHERE id=ANY($1::text[]) AND treatment_id=$2 ORDER BY date,time",
        [input.bookingIds, input.rewardTreatmentId],
      );
      if (!cuts.length)
        throw new LoyaltyError(
          "Vælg den booking, der indeholder standardklipningen. Et skægbesøg kan ikke indløse belønningen.",
          409,
        );
      cutoff = new Date(cuts[0].started);
    }
    const {
      rows: [earned],
    } = await tx.query(
      "SELECT COALESCE(sum(CASE WHEN kind='paid' THEN 1 ELSE -5 END),0)::int AS balance FROM loyalty_visits WHERE member_id=$1 AND voided_at IS NULL AND happened_at<$2 AND created_at<=$2",
      [member.id, cutoff],
    );
    if (earned.balance < 5)
      throw new LoyaltyError(
        "Belønningen var ikke optjent før dette besøg. Vælg et senere besøg.",
        409,
      );
  }
  const visitId = randomUUID();
  await tx.query(
    "INSERT INTO loyalty_visits (id,member_id,request_id,kind,paid_confirmed,reward_treatment_id,happened_at,actor_id) VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7::timestamptz,now()),$8)",
    [
      visitId,
      member.id,
      input.requestId,
      input.kind,
      input.kind === "paid",
      input.kind === "reward" ? input.rewardTreatmentId : null,
      input.happenedAt ?? null,
      actorId,
    ],
  );
  await linkBookings(tx, member, visitId, input.bookingIds);
  return { visitId, summary: await getSummary(member.id, tx), replayed: false };
}
export async function recordVisit(input: VisitInput, actorId: string) {
  return transaction(async (tx) => {
    await authorizeActor(tx, actorId);
    const member = await lockMember(tx, input.memberId);
    return recordVisitInTransaction(tx, input, actorId, member);
  });
}
export async function voidVisit(
  visitId: string,
  reason: string,
  actorId: string,
) {
  validId(visitId);
  if (typeof reason !== "string" || !reason.trim() || reason.length > 500)
    throw new LoyaltyError("Skriv en kort begrundelse.");
  return transaction(async (tx) => {
    await authorizeActor(tx, actorId);
    const {
      rows: [v],
    } = await tx.query("SELECT * FROM loyalty_visits WHERE id=$1", [visitId]);
    if (!v) throw new LoyaltyError("Besøget blev ikke fundet.", 404);
    await lockMember(tx, v.member_id);
    const {
      rows: [current],
    } = await tx.query(
      "SELECT voided_at,kind FROM loyalty_visits WHERE id=$1",
      [visitId],
    );
    if (current.voided_at) return getSummary(v.member_id, tx);
    if (
      v.kind === "paid" &&
      (await getSummary(v.member_id, tx)).stampBalance < 1
    )
      throw new LoyaltyError(
        "Fortryd først den belønning, som brugte stemplet.",
        409,
      );
    await tx.query(
      "UPDATE loyalty_visits SET voided_at=now(),voided_by=$2,void_reason=$3 WHERE id=$1",
      [visitId, actorId, reason.trim()],
    );
    await tx.query(
      "UPDATE loyalty_visit_bookings SET released_at=now() WHERE visit_id=$1 AND released_at IS NULL",
      [visitId],
    );
    return getSummary(v.member_id, tx);
  });
}
export async function attachBookings(
  visitId: string,
  bookingIds: string[],
  actorId: string,
) {
  validId(visitId);
  if (!Array.isArray(bookingIds) || bookingIds.length > 20)
    throw new LoyaltyError("Ugyldige bookinger.");
  await transaction(async (tx) => {
    await authorizeActor(tx, actorId);
    const {
      rows: [v],
    } = await tx.query("SELECT member_id FROM loyalty_visits WHERE id=$1", [
      visitId,
    ]);
    if (!v) throw new LoyaltyError("Besøget blev ikke fundet.", 404);
    const m = await lockMember(tx, v.member_id);
    const {
      rows: [current],
    } = await tx.query(
      "SELECT voided_at,kind FROM loyalty_visits WHERE id=$1",
      [visitId],
    );
    if (current.voided_at)
      throw new LoyaltyError("Besøget er annulleret.", 409);
    if (current.kind === "reward")
      throw new LoyaltyError(
        "Ret belønningsbesøget før du ændrer dets bookinger.",
        409,
      );
    await linkBookings(tx, m, visitId, bookingIds);
  });
}
