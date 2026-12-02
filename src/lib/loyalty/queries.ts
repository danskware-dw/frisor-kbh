import { getDb } from "../db/client";
import {
  type Connection,
  authorizeActor,
  validId,
  transaction,
} from "./database";
import {
  type LoyaltySummary,
  type LoyaltyRequest,
  type MemberListRow,
  type PendingRow,
  type CardView,
  LoyaltyError,
} from "./types";
export async function getSummary(
  memberId: string,
  tx: Connection = getDb().$client,
): Promise<LoyaltySummary> {
  validId(memberId);
  const {
    rows: [row],
  } = await tx.query<{ balance: number }>(
    "SELECT COALESCE(sum(CASE WHEN kind='paid' THEN 1 ELSE -5 END),0)::int AS balance FROM loyalty_visits WHERE member_id=$1 AND voided_at IS NULL",
    [memberId],
  );
  return {
    memberId,
    stampBalance: row.balance,
    availableRewards: Math.floor(row.balance / 5),
    progress: row.balance % 5,
  };
}
export const requestColumns = `id, intent_id AS "intentId", member_id AS "memberId", kind, CASE WHEN status='pending' AND expires_at<=now() THEN 'expired' ELSE status END AS status, submitted_at AS "submittedAt", expires_at AS "expiresAt", visit_id AS "visitId"`;
export async function getLatestRequest(
  memberId: string,
  tx: Connection = getDb().$client,
) {
  const { rows } = await tx.query<LoyaltyRequest>(
    // Show the latest request while pending, then for 24 hours after it was resolved or expired.
    `SELECT * FROM (SELECT ${requestColumns}, COALESCE(resolved_at, expires_at) AS "closedAt" FROM loyalty_requests WHERE member_id=$1 ORDER BY submitted_at DESC,id DESC LIMIT 1) latest WHERE status='pending' OR "closedAt">now()-interval '24 hours'`,
    [memberId],
  );
  if (!rows[0]) return null;
  const request: LoyaltyRequest & { closedAt?: unknown } = { ...rows[0] };
  delete request.closedAt;
  return request;
}
export async function getCard(memberId: string): Promise<CardView> {
  validId(memberId);
  return transaction(async (tx) => {
    await tx.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const {
      rows: [m],
    } = await tx.query(
      "SELECT name,email FROM loyalty_members WHERE id=$1 AND active=true",
      [memberId],
    );
    if (!m) throw new LoyaltyError("Log ind for at se dit kort.", 401);
    return {
      ...m,
      summary: await getSummary(memberId, tx),
      request: await getLatestRequest(memberId, tx),
    };
  });
}
const balances = `SELECT member_id, sum(CASE WHEN kind='paid' THEN 1 ELSE -5 END)::int AS balance, max(happened_at) AS last_visit FROM loyalty_visits WHERE voided_at IS NULL GROUP BY member_id`;
export async function listMembersForAdmin(
  input: { query: string; page: number },
  actorId: string,
): Promise<{ rows: MemberListRow[]; total: number }> {
  const db = getDb().$client;
  await authorizeActor(db, actorId);
  const q = `%${input.query
    .trim()
    .slice(0, 120)
    .replace(/[\\%_]/g, "\\$&")}%`;
  const page = Number.isFinite(input.page)
    ? Math.max(1, Math.floor(input.page))
    : 1;
  // Phone search ignores spaces and "+45": "12 34 56 78" finds "+4512345678".
  const digits = input.query.replace(/\D/g, "").slice(0, 20);
  const phone =
    digits.length >= 4 ? `%${digits.replace(/^45(?=\d{8}$)/, "")}%` : null;
  const match = (p: string) =>
    `(m.name ILIKE $1 OR m.email ILIKE $1 OR (${p}::text IS NOT NULL AND regexp_replace(m.phone,'\\D','','g') LIKE ${p}))`;
  const { rows } = await db.query<MemberListRow>(
    `SELECT m.id AS "memberId",m.name,m.email,m.phone,COALESCE(b.balance,0)::int AS "stampBalance",floor(COALESCE(b.balance,0)/5.0)::int AS "availableRewards",b.last_visit AS "lastVisitAt" FROM loyalty_members m LEFT JOIN (${balances}) b ON b.member_id=m.id WHERE ${match("$3")} ORDER BY m.name,m.id LIMIT 25 OFFSET $2`,
    [q, (page - 1) * 25, phone],
  );
  const {
    rows: [count],
  } = await db.query(
    `SELECT count(*)::int AS total FROM loyalty_members m WHERE ${match("$2")}`,
    [q, phone],
  );
  return { rows, total: count.total };
}
export async function listPendingRequestsForAdmin(
  actorId: string,
): Promise<PendingRow[]> {
  const db = getDb().$client;
  await authorizeActor(db, actorId);
  const { rows } = await db.query<PendingRow>(
    `SELECT r.id,r.intent_id AS "intentId",r.member_id AS "memberId",r.kind,r.status,r.submitted_at AS "submittedAt",r.expires_at AS "expiresAt",r.visit_id AS "visitId",m.name,m.email,COALESCE(b.balance,0)::int AS "stampBalance",floor(COALESCE(b.balance,0)/5.0)::int AS "availableRewards" FROM loyalty_requests r JOIN loyalty_members m ON m.id=r.member_id LEFT JOIN (${balances}) b ON b.member_id=m.id WHERE r.status='pending' AND r.expires_at>now() AND m.active=true ORDER BY r.submitted_at LIMIT 100`,
  );
  return rows;
}
export async function getMemberDetail(memberId: string, actorId: string) {
  const db = getDb().$client;
  await authorizeActor(db, actorId);
  validId(memberId);
  const {
    rows: [member],
  } = await db.query(
    "SELECT id,customer_id,name,email,phone,active FROM loyalty_members WHERE id=$1",
    [memberId],
  );
  if (!member) throw new LoyaltyError("Kunden blev ikke fundet.", 404);
  const { rows: visits } = await db.query(
    `SELECT v.id,v.member_id,v.request_id,v.kind,v.paid_confirmed,v.reward_treatment_id,v.happened_at,v.created_at,v.actor_id,v.voided_at,v.voided_by,v.void_reason,a.full_name AS actor_name,COALESCE((SELECT array_agg(booking_id) FROM loyalty_visit_bookings l WHERE l.visit_id=v.id AND l.released_at IS NULL),'{}') AS booking_ids FROM loyalty_visits v JOIN admin_users a ON a.id=v.actor_id WHERE v.member_id=$1 ORDER BY v.created_at DESC LIMIT 100`,
    [memberId],
  );
  const { rows: requests } = await db.query(
    `SELECT ${requestColumns} FROM loyalty_requests WHERE member_id=$1 ORDER BY submitted_at DESC LIMIT 50`,
    [memberId],
  );
  const { rows: bookings } = await db.query(
    `SELECT b.id,b.date,b.time,b.treatment_name,b.status,l.visit_id FROM bookings b JOIN customers c ON c.id=b.customer_id LEFT JOIN loyalty_visit_bookings l ON l.booking_id=b.id AND l.released_at IS NULL WHERE (b.customer_id=$2 OR ($2::text IS NULL AND lower(trim(c.email))=$1 AND (SELECT count(*) FROM customers WHERE lower(trim(email))=$1)=1)) AND b.status IN ('confirmed','completed') AND b.date::date + b.time::time + b.duration_minutes*interval '1 minute'<=now() AT TIME ZONE 'Europe/Copenhagen' ORDER BY b.date DESC,b.time DESC LIMIT 40`,
    [member.email, member.customer_id],
  );
  return {
    member,
    summary: await getSummary(memberId),
    visits,
    requests,
    bookings,
  };
}
